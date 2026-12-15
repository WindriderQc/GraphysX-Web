# Tout le travail restant sur la reprise GraphysX

État du 2026-12-15, après le lot BallZ2015. **54/54 fiches historiques ont une destination actuelle.** Chaque fiche garde les écarts de fidélité, les recherches ou les validations encore ouverts. Le nombre de fiches reliées mesure la couverture du catalogue. Pour les sources, les accès et les contrôles, consulter le [recensement complet](REVIVAL_CENSUS.md).

## Chantiers après BallZ2015

### 1. CubZ et lignée CubX

Chercher les 32 TVM internes et BtnExit.tvm, leurs pivots et leurs éventuels liens de clic. La version Web a déjà 32 touches montées sur les panneaux et une sortie partagée. Certaines touches étaient sans action. Garder les raccourcis Web identifiés comme tels et porter les actions d’origine quand un lien est établi. Retrouver aussi la lignée exacte des seize acteurs CubX, les réglages du screensaver, l’horloge, l’alphabet et les commandes domotiques. [CUBZ_BUTTONS.md](CUBZ_BUTTONS.md) · [CUBX_ATMEL.md](CUBX_ATMEL.md)

### 2. Fichiers et compositions encore à retrouver

Chercher ArcheChinois.TVM pour MyWorld Copy et bush1.X pour Bushx1 et ses deux copies de TestWorld. Relier chacun des trois XML à sa version de chargeur et à son contexte physique. Chercher e1impact.dds sous Resources/space_textures/Sprite, les copies Machina de clumpy_blurry.dds et flash3.dds, Metal03_normal.bmp sans suffixe pour ArduinoGUI Level 3, et NoteMgrGUI.layout avec ses éventuels callbacks, données et règles de persistance. Retrouver l’assemblage de CommonRoom1 avec sky.tvm et l’hôte de la table StockRoom à trois anneaux. Conserver les remplacements identifiés dans les visites tant que les sources correspondantes manquent. [XML_WORLDS_REVIVAL.md](XML_WORLDS_REVIVAL.md) · [EMITTER_ANIMATION_REVIVAL.md](EMITTER_ANIMATION_REVIVAL.md) · [NATIVE_GAMEPLAY_REVIVAL.md](NATIVE_GAMEPLAY_REVIVAL.md) · [REVIVAL_STATUS.md](REVIVAL_STATUS.md)

### 3. BallZ2015 après ce lot

Recouper les autres objets construits par le host avec le formulaire réellement lancé, notamment les boîtes de test, les objets de décor et le chargement StockRoom avec Zack et l’avion. Retrouver des séquences BigWay sauvegardées et le flux natif d’enregistrement des poses si une révision les fournit. Qualifier les butées et l’accrochage Newton, les extrêmes de contact, le fondu du ramassage, le rendu TV3D du feu et la conduite. Le plateau, son pied, les huit poses de départ et les huit images du feu sont dans le parcours Web. [REVIVAL_STATUS.md](REVIVAL_STATUS.md) · [PROTOTYPES_REVIVAL.md](PROTOTYPES_REVIVAL.md)

### 4. Règles, HUD, caméras et petits jeux

Relier les anciennes destinations de course, vérifier les helpers de score, caméra et fin de course, puis les contrôleurs et poses manquants des arènes ASCII et des pistes de 2011. Qualifier les deux Suzanne sur les contacts extrêmes, BallZ18 sur le solveur, les seuils de passage et les matières, et ArduinoGUI sur Newton, le décalage de hauteur, la lumière et la matière du Level 3. Chercher un hôte et des acteurs ZombieKiller natifs aboutis. Les squelettes Zombie.cpp, TODO, stubs et contrôles commentés restent des pistes à recouper dans d’autres révisions. [NATIVE_GAMEPLAY_REVIVAL.md](NATIVE_GAMEPLAY_REVIVAL.md) · [BALLZ18_REVIVAL.md](BALLZ18_REVIVAL.md) · [ZOMBIEKILLER_REVIVAL.md](ZOMBIEKILLER_REVIVAL.md)

### 5. Impreza, RacinX et FlightX

Mesurer pneus, adhérence, suspensions et vitres, recouper les véhicules orphelins, les entrées audio et réseau et les modes portés de RacinX. Retrouver et qualifier les tracés FlightX, le pilotage et les quatre formes de vol avec une réception humaine. Le relief et l’eau du Garage disposent déjà de mesures TV3D. Le mélange optique Web, les matériaux et les écarts de conduite restent à qualifier. [IMPREZA_REVIVAL.md](IMPREZA_REVIVAL.md) · [SELECTORS_REVIVAL.md](SELECTORS_REVIVAL.md) · [FLIGHTX_REVIVAL.md](FLIGHTX_REVIVAL.md) · [FLIGHTX_MODES.md](FLIGHTX_MODES.md)

### 6. Scènes, éditeurs et fidélité visuelle

Comparer les commandes et formats de l’éditeur Scene3D, les caméras et matériaux des visites, les anciens ciels et le rendu Blender Internal et Unity. Qualifier les ombres WebGL de Room2, les shaders et mélanges TV3D, le timing des émetteurs, leurs comportements compilés et leurs attaches. Chercher une composition Dominus au-delà des 28 poses de la grille d’éditeur et recouper les anciens aperçus avec leurs modèles actuels. La galerie de 65 modèles est déjà disponible. [REVIVAL_AND_UX.md](REVIVAL_AND_UX.md) · [PROTOTYPES_REVIVAL.md](PROTOTYPES_REVIVAL.md) · [PREVIEWS.md](PREVIEWS.md) · [EMITTER_ANIMATION_REVIVAL.md](EMITTER_ANIMATION_REVIVAL.md)

### 7. Matériel et protocoles

Retrouver le firmware COMOK exact, qualifier les réponses, timings et transports réels de SerialComm, ArduinoCtrl et des cinq profils du laboratoire, puis valider Atmel et MeArm sur banc autorisé. Mesurer broches, sonar, alarmes, horloge et mécanique sur le matériel correspondant. Le parcours Studio conserve la scène et les réglages de la simulation. [REVIVAL_DEVICE_LAB.md](REVIVAL_DEVICE_LAB.md) · [UNITY_DEVICE_SCENES.md](UNITY_DEVICE_SCENES.md) · [CUBX_ATMEL.md](CUBX_ATMEL.md)

### 8. Recherche d’archives et suivi des lots

Inventorier les autres sauvegardes et révisions compressées, les médias renommés et les dépôts historiques accessibles, dont Azure DevOps avec accès autorisé. Comparer noms et empreintes pour écarter les doublons déjà indexés. Les copies connues de CubXScene.rar et AtmelCubx63_2003.rar ont déjà été comparées. Pour chaque nouvelle source, consigner la provenance et le lien avec une fiche, intégrer au Studio quand le contenu s’y prête, puis vérifier la sauvegarde, le navigateur et la révision servie après déploiement. Consulter les originaux en lecture seule. [REVIVAL_STATUS.md](REVIVAL_STATUS.md) · [REVIVAL_AND_UX.md](REVIVAL_AND_UX.md)

## Travail restant dans les 54 fiches

| Fiche source | Reste à faire ou à qualifier |
| --- | --- |
| [1. Main Menu](REVIVAL_CENSUS.md#archive-census-01) | Comparer les intentions des dispositions natives sans imposer leur ancienne ergonomie. |
| [2. Select Race](REVIVAL_CENSUS.md#archive-census-02) | Les trois modes source et toutes les destinations natives ne sont pas intégralement rapprochés. |
| [3. Gameplay](REVIVAL_CENSUS.md#archive-census-03) | Les modes du commentaire TODO et la parité du solveur restent à établir. Les billes lancées utilisent le pas Web de référence. |
| [4. After Race](REVIVAL_CENSUS.md#archive-census-04) | Les autres écrans actuels gardent leurs records et scores propres. La parité de l’interface et de l’horloge natives reste à comparer. |
| [5. Scene Editor Screen](REVIVAL_CENSUS.md#archive-census-05) | Les commandes de l’éditeur natif restent des éléments de provenance ; les formats non intégrés demandent leur adaptateur. |
| [6. Math Game Screen](REVIVAL_CENSUS.md#archive-census-06) | Éclairage/rendu actuels et borne de sécurité±10000 ; aucune victoire ou reconstruction pixel par pixel revendiquée. |
| [7. Intro Physics Showcase](REVIVAL_CENSUS.md#archive-census-07) | Caméra, lumière et réponse Newton/Rapier restent adaptées. |
| [8. Arduino Math Screen](REVIVAL_CENSUS.md#archive-census-08) | Constructeur MoleculeNET opaque : taille/couleur et rendu actuels explicitement adaptés. |
| [9. Arduino BallZ Screen](REVIVAL_CENSUS.md#archive-census-09) | Les contacts et l’inertie Newton, le décalage de hauteur et l’éclairage TV3D restent à qualifier. Le chemin exact de la normale Metal03 du Level 3 est introuvable dans l’archive inspectée. Le port cale la rampe de couple sur 60 mises à jour par seconde et cadence les virages sur Rapier. |
| [10. Default Terrain / Atmosphere Scene](REVIVAL_CENSUS.md#archive-census-10) | CLDefaultScene reçoit quatre chemins vides dans NO_SCENE et son Render est vide. Les scènes de véhicule restent la référence pour l’eau, sa réflexion et sa réfraction. |
| [11. BallZ Scene](REVIVAL_CENSUS.md#archive-census-11) | Ne pas confondre la classe BallZ générique, les arènes ASCII et les maquettes sans règles terminées. |
| [12. Car Scene](REVIVAL_CENSUS.md#archive-census-12) | Le réglage du solveur et des pneus reste adapté à Rapier. InitSound est un stub dans les sources retrouvées. Les véhicules orphelins et le code réseau demeurent des pièces de provenance. |
| [13. Skybox Selector](REVIVAL_CENSUS.md#archive-census-13) | Comparer le timing et le rendu TV3D natifs. La durée de zoom, la balade à 6 degrés/s et le cadrage sont des adaptations ; Lost Valley conserve la correction des directions historiques. |
| [14. Car Selector](REVIVAL_CENSUS.md#archive-census-14) | Le callback de sélection du C++ était vide. Le mélange WebGL et le relief de présentation sont adaptés. La parité des pneus et des vitres reste à mesurer. |
| [15. CubX Hub World](REVIVAL_CENSUS.md#archive-census-15) | Lignée des seize acteurs, horloge/alphabet exacts, interactions domotiques et réception matérielle. |
| [16. CubZ Animated Cube Menu](REVIVAL_CENSUS.md#archive-census-16) | Retrouver les 33 TVM Btn1 à Btn32 et BtnExit dans une autre copie, puis établir les liens de clic là où ils existaient. Certaines touches n’avaient pas d’action. Le code, les conteneurs, les exécutables et les révisions Git examinés ont déjà été dépouillés. |
| [17. FlightX Pipe Flight](REVIVAL_CENSUS.md#archive-census-17) | Parcours originaux, réglages fins et réception humaine des modes. |
| [18. Notes Manager](REVIVAL_CENSUS.md#archive-census-18) | NoteMgrGUI.layout demeure introuvable dans les racines inspectées. Aucun modèle natif de texte, édition, suppression ou persistance n’a été établi. |
| [19. CubX Screensaver](REVIVAL_CENSUS.md#archive-census-19) | Comparer l’animation/settings et les différentes familles d’acteurs d’origine. |
| [20. Input & Device Lab](REVIVAL_CENSUS.md#archive-census-20) | Réception physique avec autorisation, firmware COMOK exact, comportement électronique Atmel, timing et mécanique native restent à établir. Broche 8, alarmes par paires et réponses synthétiques sont des adaptations documentées ; ce lien ne signifie pas une restauration complète. |
| [21. Three.js Playground](REVIVAL_CENSUS.md#archive-census-21) | Rendu historique pixel pour pixel non certifié ; les adaptations caméra/lumière et contrôles optionnels sont documentées. |
| [22. BallZ / Blender Level 1 Prototype](REVIVAL_CENSUS.md#archive-census-22) | Rendu Blender Internal et composition ou contrôleur de jeu sans équivalence établie. |
| [23. Maison Explorer](REVIVAL_CENSUS.md#archive-census-23) | Caméra de visite/éclairage actuels ; garder l’étude de volumes distincte des compositions retrouvées. |
| [24. Unity Arena Archive](REVIVAL_CENSUS.md#archive-census-24) | Rendu/éclairage du moteur Unity adaptés. |
| [25. Archive Level 1 — ASCII](REVIVAL_CENSUS.md#archive-census-25) | Helpers de score/caméra et solveur natif non établis ; la conversion de grille reste celle déjà documentée. |
| [26. Archive Level 2 — ASCII](REVIVAL_CENSUS.md#archive-census-26) | Acteurs/hôtes exacts, helpers C#, lumière et parité du solveur restent à rapprocher. |
| [27. Archive Level 3 — ASCII](REVIVAL_CENSUS.md#archive-census-27) | Caméra/lumière/handling et affectations de matières non prouvées. |
| [28. BallZ18 Level 01 — AI Circuit](REVIVAL_CENSUS.md#archive-census-28) | Conserver les écarts explicites : Rapier60Hz/PhysX50Hz, coefficients de contact, rayon de passage, ciel procédural et shader bois. Le verrou de départ et l’arrivée décalée sont réparés ; trois tours et classement du rival sont des adaptations actuelles. |
| [29. Suzanne 1](REVIVAL_CENSUS.md#archive-census-29) | Les parois, le sol et les contacts d’AirplaneLP suivent les mesures Newton dans le port Rapier. La souplesse, le frottement aux limites et la résolution des cas extrêmes gardent les écarts des deux solveurs. Les modes TODO restent documentés. |
| [30. Suzanne 2](REVIVAL_CENSUS.md#archive-census-30) | Les parois, le sol et les contacts d’AirplaneLP suivent les mesures Newton dans le port Rapier. La souplesse, le frottement aux limites et la résolution des cas extrêmes gardent les écarts des deux solveurs. Les modes TODO restent documentés. |
| [31. World 1](REVIVAL_CENSUS.md#archive-census-31) | Matériaux et intention native ; distinguer le défi ajouté. |
| [32. Map 1 (2011)](REVIVAL_CENSUS.md#archive-census-32) | Matériaux et règles originales restent à établir. |
| [33. BallZ 2011 Level 0](REVIVAL_CENSUS.md#archive-census-33) | Fidélité des matériaux, règles et boucle de fin. |
| [34. BallZ 2011 Level 1](REVIVAL_CENSUS.md#archive-census-34) | Chargeur, matières et gameplay non établis ; ne pas promouvoir SlideLong1 en course supplémentaire. |
| [35. Slide 1](REVIVAL_CENSUS.md#archive-census-35) | Commandes natives incomplètes, anneaux de débogage et parité Newton ; l’essai Rapier est actuel et accéléré. |
| [36. Slide 1A](REVIVAL_CENSUS.md#archive-census-36) | Ne pas emprunter la balle et les règles d’une autre révision. |
| [37. Level.Slides](REVIVAL_CENSUS.md#archive-census-37) | Chargeur, pose native, caméra, spawn et objectif non établis. |
| [38. Level.Steps](REVIVAL_CENSUS.md#archive-census-38) | Chargeur, pose native, spawn, collisions et objectif non établis. |
| [39. Slide Bump](REVIVAL_CENSUS.md#archive-census-39) | Chargeur, matériau/pose et règles non établis. |
| [40. Slide Bump GridTex](REVIVAL_CENSUS.md#archive-census-40) | Chargeur, pose et règles non établis. |
| [41. BallZ Track 1](REVIVAL_CENSUS.md#archive-census-41) | UpdateScene vide et contrôles commentés ; les anneaux temporaires ne prouvent pas une course. |
| [42. MyWorld](REVIVAL_CENSUS.md#archive-census-42) | Établir la version exacte du chargeur associée au XML et le contexte physique d’origine. Suzanne garde sa conversion X compacte ; caméra, lumière et normales d’inspection sont adaptées. |
| [43. MyWorld — Copy](REVIVAL_CENSUS.md#archive-census-43) | ArcheChinois.TVM demeure sans correspondance dans les index et révisions inspectés. Le contexte physique natif reste à établir. |
| [44. TestWorld](REVIVAL_CENSUS.md#archive-census-44) | bush1.X manque à l’entrée Bushx1 et à ses deux copies. Les champs du XML source et le contexte physique encore indéterminé restent documentés. |
| [45. ObjectLibrary Catalog Grid](REVIVAL_CENSUS.md#archive-census-45) | Ne pas présenter le sous-ensemble Dominus comme l’intégralité du catalogue ou un village terminé. |
| [46. Spline Flight Path](REVIVAL_CENSUS.md#archive-census-46) | Le port conserve une caméra Web et une horloge qui peut se positionner directement sur la spline. Le couplage Newton et l’exécution complète du formulaire natif restent sans équivalence. |
| [47. Anneaux / Ring Field](REVIVAL_CENSUS.md#archive-census-47) | Rapprocher les autres objets du host, les éventuels trajets BigWay sauvegardés et le flux de pose. Qualifier le déclenchement et les butées Newton, le fondu et le rendu TV3D. Le support vient de l’autre XML BallZ2015. L’association entre la table StockRoom à trois points et un hôte précis reste indéterminée. |
| [48. Voie Lactée / Milky Way](REVIVAL_CENSUS.md#archive-census-48) | Matériaux/éclairage modernes et regroupement de présentation explicités. |
| [49. Common Room](REVIVAL_CENSUS.md#archive-census-49) | L’hôte CommonRoom1/sky.tvm et son assemblage ne sont pas établis. |
| [50. Common Room 2 / Sky Space](REVIVAL_CENSUS.md#archive-census-50) | Le stockage de profondeur WebGL et l’éclairage du matériau restent adaptés. Le composant sky.tvm garde sa provenance séparée. |
| [51. Dominus Environment / Port WIP](REVIVAL_CENSUS.md#archive-census-51) | La source prouve un WIP d’environnement/éditeur, pas un village terminé. Galerie actuelle distincte de la composition. |
| [52. Piste Ovale / Impreza](REVIVAL_CENSUS.md#archive-census-52) | Le modèle ovale est une maquette dans la Galerie. Les deux CarScene utilisent leurs reliefs propres. La restitution de la physique native des voitures demeure ouverte. |
| [53. ZombieKiller](REVIVAL_CENSUS.md#archive-census-53) | Poursuivre la fidélité Newton/TV3D. Les sources inspectées attestent des sphères Human et d’un squelette Zombie.cpp. Les modèles détaillés et l’arène native autonome restent sans source confirmée. |
| [54. HLSL Shadow Mapping #23](REVIVAL_CENSUS.md#archive-census-54) | Le stockage de profondeur WebGL et l’éclairage du matériau restent adaptés. Le composant sky.tvm garde sa provenance séparée. |
