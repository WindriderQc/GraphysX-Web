# Tout le travail restant sur la reprise GraphysX

État du 2026-12-18, après la [passe sur les huit chantiers](REVIVAL_STATUS.md#passe-sur-les-huit-chantiers-du-15-décembre-2026). **54/54 fiches historiques ont une destination actuelle.** Chaque fiche garde les écarts de fidélité, les recherches ou les validations encore ouverts. Le nombre de fiches reliées mesure la couverture du catalogue. Pour les sources, les accès et les contrôles, consulter le [recensement complet](REVIVAL_CENSUS.md).

## Chantiers après BallZ2015

### 1. CubZ et lignée CubX

Chercher les 32 TVM internes et BtnExit.tvm, leurs pivots et leurs éventuels liens de clic. La version Web a déjà 32 touches montées sur les panneaux et une sortie partagée. CubZ est resté une maquette avec des touches sans action. Garder les raccourcis Web identifiés comme tels et porter les actions d’origine quand un lien est établi. Retrouver aussi la lignée exacte des seize acteurs CubX, les réglages du screensaver, l’horloge, l’alphabet et les commandes domotiques. [CUBZ_BUTTONS.md](CUBZ_BUTTONS.md) · [CUBX_ATMEL.md](CUBX_ATMEL.md)

### 2. Fichiers et compositions encore à retrouver

Chercher ArcheChinois.TVM pour MyWorld Copy et bush1.X pour Bushx1 et ses deux copies de TestWorld. Relier chacun des trois XML à sa version de chargeur et à son contexte physique. Chercher e1impact.dds sous Resources/space_textures/Sprite, les copies Machina de clumpy_blurry.dds et flash3.dds, Metal03_normal.bmp sans suffixe pour ArduinoGUI Level 3, et NoteMgrGUI.layout avec ses éventuels callbacks, données et règles de persistance. Retrouver l’assemblage de CommonRoom1 avec sky.tvm et l’hôte de la table StockRoom à trois anneaux. Conserver les remplacements identifiés dans les visites tant que les sources correspondantes manquent. [XML_WORLDS_REVIVAL.md](XML_WORLDS_REVIVAL.md) · [EMITTER_ANIMATION_REVIVAL.md](EMITTER_ANIMATION_REVIVAL.md) · [NATIVE_GAMEPLAY_REVIVAL.md](NATIVE_GAMEPLAY_REVIVAL.md) · [REVIVAL_STATUS.md](REVIVAL_STATUS.md)

### 3. BallZ2015 après ce lot

L’avion de StockRoom suit la spline mesurée. BigWay sauvegarde les poses et le XML. Deux essais de la glissière comparent les contacts et les butées dans Newton et Rapier. Le feu reprend le panneau face caméra, son pivot au pied et les huit images source. Retrouver l’exécutable du XML V1_3, une révision native qui fait fonctionner la glissière et les séquences BigWay d’époque. Reprendre les écarts de choc latéral et de durée du transport. Mesurer le fondu du ramassage et comparer le détourage TV3D lorsque le banc Direct3D9 redémarre. Qualifier la conduite. [REVIVAL_STATUS.md](REVIVAL_STATUS.md) · [PROTOTYPES_REVIVAL.md](PROTOTYPES_REVIVAL.md)

### 4. Règles, HUD, caméras et petits jeux

Le sélecteur Suzanne propose trois variantes Web. ArduinoGUI retrouve les compteurs et la caméra des trois arènes ASCII. La branche 999 de BallZ 2011 relie Level 0 à sa station dans Petits jeux. Chercher un lancement natif de cette branche, les chargeurs de Map1 et Level1 et les commandes matérielles. Pour Suzanne, rapprocher les six reprises de contact des huit reprises Newton et réduire la dérive de rotation. Pour BallZ18, comparer les contacts simultanés et le personnage sur NavMesh dans Unity. Les chocs simultanés et en chaîne du Level 2 ainsi que deux sauvetages successifs sont mesurés. Le banc couvre aussi le choc triple, seize chocs de canettes, la chute sur 180 pas et un tour avec les dix canettes au Level 3. La réduction angulaire Newton des canettes est intégrée. Trois vitesses au mur, six contacts canette-plateforme et trois chutes de 60 secondes sont mesurés. Le rebond des canettes sur un bloc et proche du bord est rétabli. Le glissement pondéré et l’ordre stable améliorent l’effondrement et retrouvent 123 des 209 pas en durée cumulée sur le tour. Rapprocher encore la durée des contacts bille-canette, les poses, sorties et endormissements individuels. Les deux premiers Levels reprennent les sorties de jonction mesurées sur Newton. Le banc TV3D a mesuré les lampes du Level 3. Le relief exact dépend encore du BMP sans suffixe. La chaîne Scene3D confirme dix Human et leur cadence. Chercher une autre version contenant une chasse et des zombies aboutis. [NATIVE_GAMEPLAY_REVIVAL.md](NATIVE_GAMEPLAY_REVIVAL.md) · [BALLZ18_REVIVAL.md](BALLZ18_REVIVAL.md) · [ZOMBIEKILLER_REVIVAL.md](ZOMBIEKILLER_REVIVAL.md)

### 5. Impreza, RacinX et FlightX

Le frein arrière et les priorités clavier Atmel sont repris. Les rotations combinées de la visite FlightX sont mesurées dans TV3D. Mesurer pneus, adhérence, suspensions et vitres, recouper les véhicules orphelins, les entrées audio et réseau et les modes portés de RacinX. Retrouver et qualifier les tracés FlightX, le pilotage et les quatre formes de vol avec une réception humaine. Le relief et l’eau du Garage disposent déjà de mesures TV3D. Le mélange optique Web, les matériaux et les écarts de conduite restent à qualifier. [IMPREZA_REVIVAL.md](IMPREZA_REVIVAL.md) · [SELECTORS_REVIVAL.md](SELECTORS_REVIVAL.md) · [FLIGHTX_REVIVAL.md](FLIGHTX_REVIVAL.md) · [FLIGHTX_MODES.md](FLIGHTX_MODES.md)

### 6. Scènes, éditeurs et fidélité visuelle

Comparer les commandes et formats de l’éditeur Scene3D, les caméras et matériaux des visites, les anciens ciels et le rendu Blender Internal et Unity. Qualifier les ombres WebGL de Room2, les shaders et mélanges TV3D, le timing des émetteurs, leurs comportements compilés et leurs attaches. Chercher une composition Dominus au-delà des 28 poses de la grille d’éditeur et recouper les anciens aperçus avec leurs modèles actuels. La galerie de 65 modèles est déjà disponible. [REVIVAL_AND_UX.md](REVIVAL_AND_UX.md) · [PROTOTYPES_REVIVAL.md](PROTOTYPES_REVIVAL.md) · [PREVIEWS.md](PREVIEWS.md) · [EMITTER_ANIMATION_REVIVAL.md](EMITTER_ANIMATION_REVIVAL.md)

### 7. Matériel et protocoles

Deux variantes Atmel sont retrouvées. Le banc de la carte RTC rejoue le ping, l’horloge, le registre P1 et les huit alarmes de Test.rar. Retrouver le firmware COMOK exact, qualifier les réponses et transports réels de SerialComm et ArduinoCtrl, puis confirmer broches, sonar, alarmes, horloge et mécanique sur banc. Le Studio conserve l’état visuel du banc. [REVIVAL_DEVICE_LAB.md](REVIVAL_DEVICE_LAB.md) · [UNITY_DEVICE_SCENES.md](UNITY_DEVICE_SCENES.md) · [CUBX_ATMEL.md](CUBX_ATMEL.md)

### 8. Recherche d’archives et suivi des lots

Inventorier les autres sauvegardes, révisions compressées et médias renommés. Comparer noms et empreintes pour écarter les doublons déjà indexés. Les neuf commits de la branche Azure master concordent avec la copie locale. Les copies connues de CubXScene.rar et AtmelCubx63_2003.rar ont déjà été comparées. Pour chaque nouvelle source, consigner la provenance et le lien avec une fiche, intégrer au Studio quand le contenu s’y prête, puis vérifier la sauvegarde, le navigateur et la révision servie après déploiement. Consulter les originaux en lecture seule. [REVIVAL_STATUS.md](REVIVAL_STATUS.md) · [REVIVAL_AND_UX.md](REVIVAL_AND_UX.md)

## Travail restant dans les 54 fiches

| Fiche source | Reste à faire ou à qualifier |
| --- | --- |
| [1. Main Menu](REVIVAL_CENSUS.md#archive-census-01) | Comparer les intentions des dispositions natives sans imposer leur ancienne ergonomie. |
| [2. Select Race](REVIVAL_CENSUS.md#archive-census-02) | Recouper les autres destinations de course. Les variantes de cinq tours et deux minutes du commentaire demandent une preuve distincte. |
| [3. Gameplay](REVIVAL_CENSUS.md#archive-census-03) | Les modes du commentaire TODO et la parité du solveur restent à établir. Les billes lancées utilisent le pas Web de référence. |
| [4. After Race](REVIVAL_CENSUS.md#archive-census-04) | Les autres écrans actuels gardent leurs records et scores propres. La parité de l’interface et de l’horloge natives reste à comparer. |
| [5. Scene Editor Screen](REVIVAL_CENSUS.md#archive-census-05) | Les commandes de l’éditeur natif restent des éléments de provenance ; les formats non intégrés demandent leur adaptateur. |
| [6. Math Game Screen](REVIVAL_CENSUS.md#archive-census-06) | Éclairage/rendu actuels et borne de sécurité±10000 ; aucune victoire ou reconstruction pixel par pixel revendiquée. |
| [7. Intro Physics Showcase](REVIVAL_CENSUS.md#archive-census-07) | Caméra, lumière et réponse Newton/Rapier restent adaptées. |
| [8. Arduino Math Screen](REVIVAL_CENSUS.md#archive-census-08) | Constructeur MoleculeNET opaque : taille/couleur et rendu actuels explicitement adaptés. |
| [9. Arduino BallZ Screen](REVIVAL_CENSUS.md#archive-census-09) | Les impacts multiples mesurés et les deux sauvetages sont intégrés. Le glissement des contacts porteurs et le rebond sur une face qui soutient le centre de la canette sont adaptés. Les contacts simultanés, la durée des contacts bille-canette et les trajectoires individuelles après la chute de la pile restent à rapprocher. L’éclairage ponctuel reprend l’effet de portée mesuré en TV3D. Le décalage de hauteur et la normale Metal03 exacte du Level 3 restent à retrouver. |
| [10. Default Terrain / Atmosphere Scene](REVIVAL_CENSUS.md#archive-census-10) | CLDefaultScene reçoit quatre chemins vides dans NO_SCENE et son Render est vide. Les scènes de véhicule restent la référence pour l’eau, sa réflexion et sa réfraction. |
| [11. BallZ Scene](REVIVAL_CENSUS.md#archive-census-11) | Ne pas confondre la classe BallZ générique, les arènes ASCII et les maquettes sans règles terminées. |
| [12. Car Scene](REVIVAL_CENSUS.md#archive-census-12) | Le réglage du solveur et des pneus reste adapté à Rapier. InitSound est un stub dans les sources retrouvées. Les véhicules orphelins et le code réseau demeurent des pièces de provenance. |
| [13. Skybox Selector](REVIVAL_CENSUS.md#archive-census-13) | Comparer le timing et le rendu TV3D natifs. La durée de zoom, la balade à 6 degrés/s et le cadrage sont des adaptations ; Lost Valley conserve la correction des directions historiques. |
| [14. Car Selector](REVIVAL_CENSUS.md#archive-census-14) | Le callback de sélection du C++ était vide. Le mélange WebGL et le relief de présentation sont adaptés. La parité des pneus et des vitres reste à mesurer. |
| [15. CubX Hub World](REVIVAL_CENSUS.md#archive-census-15) | Lignée des seize acteurs, horloge/alphabet exacts, interactions domotiques et réception matérielle. |
| [16. CubZ Animated Cube Menu](REVIVAL_CENSUS.md#archive-census-16) | Retrouver les modèles Btn1.tvm à Btn32.tvm et BtnExit.tvm. CubZ est resté une maquette avec des touches sans action. Reprendre les liens de clic établis par les sources. Les neuf commits Azure sont déjà dans la copie locale examinée. |
| [17. FlightX Pipe Flight](REVIVAL_CENSUS.md#archive-census-17) | Parcours originaux, réglages fins et réception humaine des modes. |
| [18. Notes Manager](REVIVAL_CENSUS.md#archive-census-18) | NoteMgrGUI.layout demeure introuvable dans les racines inspectées. Aucun modèle natif de texte, édition, suppression ou persistance n’a été établi. |
| [19. CubX Screensaver](REVIVAL_CENSUS.md#archive-census-19) | Comparer l’animation/settings et les différentes familles d’acteurs d’origine. |
| [20. Input & Device Lab](REVIVAL_CENSUS.md#archive-census-20) | Qualifier la réception physique, le firmware COMOK exact, le circuit Atmel, les timings et la mécanique. Les anciennes alarmes par paires et les réponses synthétiques du prototype Web restent identifiées. |
| [21. Three.js Playground](REVIVAL_CENSUS.md#archive-census-21) | Rendu historique pixel pour pixel non certifié ; les adaptations caméra/lumière et contrôles optionnels sont documentées. |
| [22. BallZ / Blender Level 1 Prototype](REVIVAL_CENSUS.md#archive-census-22) | Rendu Blender Internal et composition ou contrôleur de jeu sans équivalence établie. |
| [23. Maison Explorer](REVIVAL_CENSUS.md#archive-census-23) | Caméra de visite/éclairage actuels ; garder l’étude de volumes distincte des compositions retrouvées. |
| [24. Unity Arena Archive](REVIVAL_CENSUS.md#archive-census-24) | Rendu/éclairage du moteur Unity adaptés. |
| [25. Archive Level 1 — ASCII](REVIVAL_CENSUS.md#archive-census-25) | Qualifier le suivi TV3D. Le sauvetage retrouve le retour à la piste et les pas de capture mesurés avec la chute bornée. Les tours est, ouest et diagonal se terminent sous Newton et Rapier avec les mêmes points de souris. Le rejeu ouest atteint 37,92 s contre 38,02 s sous Newton et son écart RMS descend à 0,29 unité. Le diagonal atteint 29,75 s contre 29,87 s. |
| [26. Archive Level 2 — ASCII](REVIVAL_CENSUS.md#archive-census-26) | Les chocs simultanés et en chaîne retrouvent les premiers pas de contact. Le témoin décalé réagit un pas plus tôt au second impact. Le rebond au mur peut précéder Newton d’un pas et la rotation varie selon l’ordre de création des corps. Le rayon de 0,001225 unité ramène la sortie de la jonction au pas 90 comme dans Newton. Les deux tours principaux se terminent avec les mêmes points de souris. |
| [27. Archive Level 3 — ASCII](REVIVAL_CENSUS.md#archive-census-27) | Metal03_normal.bmp sans suffixe manque dans les copies et les 153 conteneurs inspectés. Le relief exact et le suivi après changement de grille restent ouverts. Les contacts simultanés canette-bille-plateforme, la durée des contacts bille-canette, les poses et les endormissements restent à rapprocher. Une ou deux canettes quittent le plateau dans les trois essais Newton, contre une à cinq dans les douze essais Rapier isolés. |
| [28. BallZ18 Level 01 — AI Circuit](REVIVAL_CENSUS.md#archive-census-28) | Mesurer dans Unity les contacts simultanés, les rebonds successifs et le personnage sur NavMesh. Le ciel procédural et le shader bois restent à rapprocher. Le défi de trois tours conserve le départ verrouillé, l’arrivée corrigée et le classement Web. |
| [29. Suzanne 1](REVIVAL_CENSUS.md#archive-census-29) | Le premier contact ou son absence concorde dans 25 essais. Affiner l’impulsion au sol de l’avion, les chocs de queue et de travers, la rotation pendant le choc et les contacts successifs. Les modes TODO restent documentés. |
| [30. Suzanne 2](REVIVAL_CENSUS.md#archive-census-30) | Le premier contact ou son absence concorde dans 25 essais. Affiner l’impulsion au sol de l’avion, les chocs de queue et de travers, la rotation pendant le choc et les contacts successifs. Les modes TODO restent documentés. |
| [31. World 1](REVIVAL_CENSUS.md#archive-census-31) | Matériaux et intention native ; distinguer le défi ajouté. |
| [32. Map 1 (2011)](REVIVAL_CENSUS.md#archive-census-32) | Retrouver un chargeur de Map1, ses matériaux et ses éventuels appels de score, caméra et arrivée hors du programme de 2011 inspecté. |
| [33. BallZ 2011 Level 0](REVIVAL_CENSUS.md#archive-census-33) | Retrouver un démarrage sur 999 et mesurer le suivi TV3D, le contact Newton et la commande sur manette. Le binaire conservé démarre sur 777. |
| [34. BallZ 2011 Level 1](REVIVAL_CENSUS.md#archive-census-34) | Chercher un hôte de Level1 ou SlideLong1 avec matières et règles actives. Aucun branchement établi dans le programme de 2011. |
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
| [47. Anneaux / Ring Field](REVIVAL_CENSUS.md#archive-census-47) | Retrouver l’exécutable du XML V1_3, les trajets BigWay d’époque et une révision native exécutable de la glissière. La butée basse et la coupure à la porte haute sont mesurées sur banc. Le choc latéral et le trajet complet avec la bille gardent des écarts. Mesurer l’opacité de l’éclat et comparer le détourage du feu. Le banc Direct3D9 échoue actuellement à l’initialisation. L’hôte de la table StockRoom à trois points reste indéterminé. |
| [48. Voie Lactée / Milky Way](REVIVAL_CENSUS.md#archive-census-48) | Matériaux/éclairage modernes et regroupement de présentation explicités. |
| [49. Common Room](REVIVAL_CENSUS.md#archive-census-49) | L’hôte CommonRoom1/sky.tvm et son assemblage ne sont pas établis. |
| [50. Common Room 2 / Sky Space](REVIVAL_CENSUS.md#archive-census-50) | Le stockage de profondeur WebGL et l’éclairage du matériau restent adaptés. Le composant sky.tvm garde sa provenance séparée. |
| [51. Dominus Environment / Port WIP](REVIVAL_CENSUS.md#archive-census-51) | La source prouve un WIP d’environnement/éditeur, pas un village terminé. Galerie actuelle distincte de la composition. |
| [52. Piste Ovale / Impreza](REVIVAL_CENSUS.md#archive-census-52) | Le modèle ovale est une maquette dans la Galerie. Les deux CarScene utilisent leurs reliefs propres. La restitution de la physique native des voitures demeure ouverte. |
| [53. ZombieKiller](REVIVAL_CENSUS.md#archive-census-53) | Poursuivre la fidélité Newton/TV3D. Les sources inspectées attestent des sphères Human et d’un squelette Zombie.cpp. Les modèles détaillés et l’arène native autonome restent sans source confirmée. |
| [54. HLSL Shadow Mapping #23](REVIVAL_CENSUS.md#archive-census-54) | Le stockage de profondeur WebGL et l’éclairage du matériau restent adaptés. Le composant sky.tvm garde sa provenance séparée. |
