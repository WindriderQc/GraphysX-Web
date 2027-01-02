# Les 54 fiches historiques, rapprochées du produit actuel

Rapprochement du 2027-01-02. **54 fiches ont une destination ou un sous-ensemble actuel ; 0 restent sans accès produit établi.** Ces nombres mesurent des liens documentés, pas une restauration complète ni 54 réceptions navigateur.

Le recensement du 18 juillet est conservé dans une fixture et identifié par empreinte. Ses anciens états ne sont jamais réutilisés comme note d’achèvement. Les écrans, les jeux et les maquettes restent des catégories distinctes ; les alias ne créent pas de scènes supplémentaires.

Chaque destination de catalogue donne son vrai identifiant et son entrée dans l’interface. Un identifiant de catalogue n’est pas une URL `?scene=`. Les routes directes sont indiquées uniquement lorsqu’elles existent.

Les contrôles liés sont des points d’entrée reproductibles ; leur présence ne signifie pas qu’ils ont tous été exécutés sur cette révision. Les résultats de chaque livraison restent dans la PR et les reçus de qualification. Aucune ligne n’autorise une suppression de l’archive.

<a id="archive-census-01"></a>
## 1. Main Menu

Source : 1. Scene3D application flow, ligne 47 du recensement. État daté : `RESTORED`.

**Aujourd’hui : destination actuelle, avec limites explicites.** L’accueil actuel sépare création, jeux et archives. Les anciens menus sont une provenance, pas une seconde application à conserver.

- Accueil — [?intro=0](https://graphysx.specialblend.ca/?intro=0) ; [branchement](../src/main.ts).

À poursuivre : Comparer les intentions des dispositions natives sans imposer leur ancienne ergonomie.

Implémentation / données : [src/showroom-welcome.ts](../src/showroom-welcome.ts).

Contrôles liés : [smoke-ux-navigation.mjs](../scripts/smoke-ux-navigation.mjs).

<a id="archive-census-02"></a>
## 2. Select Race

Source : 1. Scene3D application flow, ligne 48 du recensement. État daté : `RESTORED`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Le menu BallZ et les listes de jeux donnent accès aux parcours actuels. Suzanne propose la règle C++ des deux anneaux ainsi que les trois choix du layout CEGUI en variantes Web.

- Accueil → Jeux — `games-shelf` ; [branchement](../src/main.ts).

À poursuivre : Recouper les autres destinations de course. Les variantes de cinq tours et deux minutes du commentaire demandent une preuve distincte.

Implémentation / données : [src/ballz-menu.ts](../src/ballz-menu.ts), [src/games-shelf.ts](../src/games-shelf.ts), [src/scene3d-race-options.ts](../src/scene3d-race-options.ts), [src/content/scene3d-layout-sources.json](../src/content/scene3d-layout-sources.json).

Contrôles liés : [smoke-ballz.mjs](../scripts/smoke-ballz.mjs), [smoke-archive-cup.mjs](../scripts/smoke-archive-cup.mjs), [smoke-scene3d-race-options.mjs](../scripts/smoke-scene3d-race-options.mjs), [audit-scene3d-layouts.mjs](../scripts/audit-scene3d-layouts.mjs).

<a id="archive-census-03"></a>
## 3. Gameplay

Source : 1. Scene3D application flow, ligne 49 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les deux profils Scene3D reprennent le seuil de deux anneaux, les tours indépendants, le HUD, la caméra et le lancer de bille sur B. Le Studio conserve les scènes et leurs règles. Les ajouts actifs du host sont présents dans les deux scènes, dont les humains en flammes, planètes, panneau Finish et sons. La couche de nuages des cinq planètes Scene3D utilise désormais la couverture alpha issue de la carte StockRoom.

- Accueil → Jeux / BallZ / Archive Cup — `archive-ballz-level1` ; [branchement](../src/main.ts).
- Jeux ou Archives → Petits jeux · les versions d’origine — [?app=native-games](https://graphysx.specialblend.ca/?app=native-games) ; [branchement](../src/main.ts).

À poursuivre : Les modes du commentaire TODO et la parité du solveur restent à établir. Les billes lancées utilisent le pas Web de référence.

Implémentation / données : [src/ballz-level-scene.ts](../src/ballz-level-scene.ts), [src/race-definitions.ts](../src/race-definitions.ts), [src/native-games-scene.ts](../src/native-games-scene.ts), [public/assets/ports/native-gameplay-v2.json](../public/assets/ports/native-gameplay-v2.json), [src/scene3d-gameplay-extras.ts](../src/scene3d-gameplay-extras.ts), [src/scene3d-host-scene.ts](../src/scene3d-host-scene.ts), [public/assets/ports/scene3d-finish.json](../public/assets/ports/scene3d-finish.json), [src/scene3d-planets.ts](../src/scene3d-planets.ts), [scripts/fixtures/prototypes/archive-cloud-alpha.json](../scripts/fixtures/prototypes/archive-cloud-alpha.json).

Contrôles liés : [smoke-ballz.mjs](../scripts/smoke-ballz.mjs), [smoke-archive-cup.mjs](../scripts/smoke-archive-cup.mjs), [native-gameplay.test.mjs](../test/native-gameplay.test.mjs), [smoke-native-gameplay.mjs](../scripts/smoke-native-gameplay.mjs), [smoke-native-gameplay-lifecycle.mjs](../scripts/smoke-native-gameplay-lifecycle.mjs), [native-gameplay-composition.test.mjs](../test/native-gameplay-composition.test.mjs).

<a id="archive-census-04"></a>
## 4. After Race

Source : 1. Scene3D application flow, ligne 50 du recensement. État daté : `RESTORED`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les résultats Suzanne affichent le temps et le score sur le nombre total d’anneaux. Niveau suivant et Menu principal sont disponibles dans le dialogue.

- Jeux → terminer une course — `after-race` ; [branchement](../src/main.ts).

À poursuivre : Les autres écrans actuels gardent leurs records et scores propres. La parité de l’interface et de l’horloge natives reste à comparer.

Implémentation / données : [src/ballz-play.ts](../src/ballz-play.ts).

Contrôles liés : [smoke-results-browser.mjs](../scripts/smoke-results-browser.mjs), [smoke-native-gameplay.mjs](../scripts/smoke-native-gameplay.mjs).

<a id="archive-census-05"></a>
## 5. Scene Editor Screen

Source : 1. Scene3D application flow, ligne 51 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** L’atelier Scene3D réunit la Voie lactée statique, la sphère EarthHI, le cube TwoWay en chute, le damier et le shader PPL. Le Studio ouvre et assemble six XML StockRoom et BallZ2015 (36 objets actifs, huit modèles X) ou un fichier local, avec annulation par lot, visée, déplacement, axes et affichage des collisions Rapier. La variante Suzanne1 V1_0 reprend les matières et colliders de l’ancien chargeur. Les fichiers originaux sont téléchargeables. La couche de nuages des cinq planètes Scene3D utilise désormais la couverture alpha issue de la carte StockRoom.

- Accueil → Studio → Scene3D — `studio` ; [branchement](../src/platform-editor.ts).
- Archives → Scene3D · L’atelier orbital — `archive-scene3d-editor` ; [branchement](../src/main.ts).
- Archives → Mondes XML → Scènes StockRoom et BallZ2015 — [?app=xml-worlds](https://graphysx.specialblend.ca/?app=xml-worlds) ; [branchement](../src/archive-xml-worlds-app.ts).

À poursuivre : Les gestes de visée et le pas de déplacement sont adaptés au Studio. Le mélange couleur TV3D, le rendu natif et la carte de nuages haute résolution restent à qualifier. L’export XML v1.2 est limité aux objets compatibles. Les modèles et animations se conservent en v2.

Implémentation / données : [src/studio-simple.ts](../src/studio-simple.ts), [src/scene3d-editor.ts](../src/scene3d-editor.ts), [src/scene3d-tools.ts](../src/scene3d-tools.ts), [src/scene3d-diagnostics.ts](../src/scene3d-diagnostics.ts), [docs/SCENE3D_EDITOR.md](../docs/SCENE3D_EDITOR.md), [src/agent-world-legacy-xml.ts](../src/agent-world-legacy-xml.ts), [src/stockroom-scenes.ts](../src/stockroom-scenes.ts), [src/content/stockroom-scenes.json](../src/content/stockroom-scenes.json), [scripts/vendor-stockroom-scenes.mjs](../scripts/vendor-stockroom-scenes.mjs), [docs/STOCKROOM_SCENES_REVIVAL.md](../docs/STOCKROOM_SCENES_REVIVAL.md), [docs/BALLZ2015_ACTOR_LEVEL_REVIVAL.md](../docs/BALLZ2015_ACTOR_LEVEL_REVIVAL.md), [src/scene3d-planets.ts](../src/scene3d-planets.ts), [scripts/fixtures/prototypes/archive-cloud-alpha.json](../scripts/fixtures/prototypes/archive-cloud-alpha.json).

Contrôles liés : [smoke-studio-simple.mjs](../scripts/smoke-studio-simple.mjs), [smoke-my-creations.mjs](../scripts/smoke-my-creations.mjs), [stockroom-recovery.test.mjs](../test/stockroom-recovery.test.mjs), [smoke-stockroom-scenes.mjs](../scripts/smoke-stockroom-scenes.mjs), [smoke-scene3d-editor.mjs](../scripts/smoke-scene3d-editor.mjs), [scene3d-editor.test.mjs](../test/scene3d-editor.test.mjs), [smoke-scenenet-xml.mjs](../scripts/smoke-scenenet-xml.mjs).

<a id="archive-census-06"></a>
## 6. Math Game Screen

Source : 1. Scene3D application flow, ligne 52 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Le profil Math C++ retrouve 10000 cubes, domaine entier, hauteurs brutes, A/B/C/M et caméra source ; X reste sans effet. Le Math Lab actuel reste séparé.

- Accueil → Math Lab — [math-lab.html](https://graphysx.specialblend.ca/math-lab.html) ; [branchement](../src/main.ts).
- Jeux ou Archives → Petits jeux · les versions d’origine — [?app=native-games](https://graphysx.specialblend.ca/?app=native-games) ; [branchement](../src/main.ts).

À poursuivre : Éclairage/rendu actuels et borne de sécurité±10000 ; aucune victoire ou reconstruction pixel par pixel revendiquée.

Implémentation / données : [src/math-lab-page.ts](../src/math-lab-page.ts), [src/native-games-scene.ts](../src/native-games-scene.ts), [public/assets/ports/native-gameplay-v2.json](../public/assets/ports/native-gameplay-v2.json).

Contrôles liés : [smoke-math-lab.mjs](../scripts/smoke-math-lab.mjs), [native-gameplay.test.mjs](../test/native-gameplay.test.mjs), [smoke-native-gameplay.mjs](../scripts/smoke-native-gameplay.mjs), [smoke-native-gameplay-lifecycle.mjs](../scripts/smoke-native-gameplay-lifecycle.mjs).

<a id="archive-census-07"></a>
## 7. Intro Physics Showcase

Source : 2. ArduinoGUI screen flow, ligne 61 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** L’accueil ArduinoGUI retrouve SkyX, le sol Alien, les 20 cylindres à huit côtés, les dix textures Coke et le panneau à quatre sommets. Le sélecteur boucle sur les trois captures d’origine et mène à BallZ ou à Math C#. Le Studio conserve les poses et le panneau. Impact reprend les vingt cylindres dans trois défis Web à la bille, jouables aussi en mode Test après sauvegarde Studio.

- Accueil → Archives — `archive-native-intro` ; [branchement](../src/shelf-thumbnails.ts).
- Impact → Les tours, Les bandes ou Le pont — [?app=impact](https://graphysx.specialblend.ca/?app=impact) ; [branchement](../src/main.ts).
- Jeux → Tous → Impact · La table Alien — `archive-impact` ; [branchement](../src/main.ts).

À poursuivre : Éclairage, échantillonnage du shader funky.shade, cadrage mobile et contacts Rapier adaptés. Le comportement exact sous TV3D et Newton reste à comparer.

Implémentation / données : [src/archive-revival-scenes.ts](../src/archive-revival-scenes.ts), [src/arduino-intro-picker.ts](../src/arduino-intro-picker.ts), [src/native-games-app.ts](../src/native-games-app.ts), [src/impact-scene.ts](../src/impact-scene.ts), [src/impact-app.ts](../src/impact-app.ts).

Contrôles liés : [smoke-revival.mjs](../scripts/smoke-revival.mjs), [revival.test.mjs](../test/revival.test.mjs), [smoke-arduino-intro.mjs](../scripts/smoke-arduino-intro.mjs), [smoke-impact.mjs](../scripts/smoke-impact.mjs), [impact.test.mjs](../test/impact.test.mjs), [smoke-arcade-tour.mjs](../scripts/smoke-arcade-tour.mjs).

<a id="archive-census-08"></a>
## 8. Arduino Math Screen

Source : 2. ArduinoGUI screen flow, ligne 62 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** La grille C# retrouve les cubes de 0,9 unité et le dégradé RVB par rangée confirmés par MoleculeNET.cpp et Molecule.cpp. Caméra, conversions FormMath A/B/C, M à 1 et X sans effet. L’accueil ArduinoGUI donne accès à Math par Z. Les curseurs A, B, C et X sont actifs pendant la démonstration. C bascule entre la vue fixe et le déplacement au clavier et à la souris. Le Studio conserve les coefficients.

- Accueil → Math Lab — [math-lab.html](https://graphysx.specialblend.ca/math-lab.html) ; [branchement](../src/main.ts).
- Jeux ou Archives → Petits jeux · les versions d’origine — [?app=native-games](https://graphysx.specialblend.ca/?app=native-games) ; [branchement](../src/main.ts).

À poursuivre : Éclairage et matériaux du dégradé adaptés au Web. La pose de départ en caméra libre, le lissage à 60 Hz et les gestes de visée sont des adaptations documentées.

Implémentation / données : [src/math-lab-page.ts](../src/math-lab-page.ts), [src/native-games-scene.ts](../src/native-games-scene.ts), [public/assets/ports/native-gameplay-v6.json](../public/assets/ports/native-gameplay-v6.json), [src/native-games-math.ts](../src/native-games-math.ts).

Contrôles liés : [smoke-math-lab.mjs](../scripts/smoke-math-lab.mjs), [native-gameplay.test.mjs](../test/native-gameplay.test.mjs), [smoke-native-gameplay.mjs](../scripts/smoke-native-gameplay.mjs), [smoke-native-gameplay-lifecycle.mjs](../scripts/smoke-native-gameplay-lifecycle.mjs), [smoke-arduino-intro.mjs](../scripts/smoke-arduino-intro.mjs).

<a id="archive-census-09"></a>
## 9. Arduino BallZ Screen

Source : 2. ArduinoGUI screen flow, ligne 63 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les trois profils ArduinoGUI retrouvent les vingt anneaux, leurs jetons, leur jet rouge, le score et le record par niveau, le tracé du dernier tour, la caméra orbitale, la piste et le sauvetage AirplaneLP. Les sols reprennent leurs textures à 6 × 6, et les dix humains du Level 2 retrouvent leurs flammes, la fumée et leurs déplacements. La bille vise au sol et roule par couple progressif pendant le clic. Le banc Newton couvre les tours, six impacts unitaires, six configurations à deux humains, cinq essais de groupe sur la grille, seize chocs de canettes, cinq relevés sur 180 pas, six témoins canette-plateforme avec points et vitesses tangentielles, six chocs ou poussées simultanés et quatre extraits du tour original, trois vitesses au mur, trois chutes sur 3 600 pas et un tour avec la pile active. Les cibles successives du sauvetage et le retour de l’avion sur la piste sont vérifiés avec la DLL TV3D. Le panneau Arduino pilote le robot PhysXRobot, accessible au laboratoire en simulation.

- Accueil → Jeux / BallZ / Archive Cup — `archive-ballz-level1` ; [branchement](../src/main.ts).
- Jeux ou Archives → Petits jeux · les versions d’origine — [?app=native-games](https://graphysx.specialblend.ca/?app=native-games) ; [branchement](../src/main.ts).

À poursuivre : Les impacts multiples mesurés et les deux sauvetages sont intégrés. Le glissement des contacts porteurs et le rebond sur une face qui soutient le centre de la canette sont adaptés. La rampe cinétique permet à la course immédiate de retrouver 146 pas avec impact et support, face à 143 dans le tour Newton jusqu’à l’arrivée. La rotation des canettes est limitée dans leur pose physique, avec une erreur moyenne d’orientation de 37° contre 53° auparavant sur six chocs rapides. Les impulsions simultanées, certaines poussées et les trajectoires individuelles après la chute de la pile restent adaptées. L’éclairage ponctuel reprend l’effet de portée mesuré en TV3D. Le décalage de hauteur et la normale Metal03 exacte du Level 3 restent à retrouver.

Implémentation / données : [src/ballz-level-scene.ts](../src/ballz-level-scene.ts), [src/native-games-scene.ts](../src/native-games-scene.ts), [src/arduino-native-scene.ts](../src/arduino-native-scene.ts), [src/arduino-game-effects.ts](../src/arduino-game-effects.ts), [src/arduino-records.ts](../src/arduino-records.ts), [src/agent-world-wander.ts](../src/agent-world-wander.ts), [src/native-ball-mouse-drive.ts](../src/native-ball-mouse-drive.ts), [public/assets/ports/arduino-native/controls-v1.json](../public/assets/ports/arduino-native/controls-v1.json), [public/assets/ports/arduino-native/materials-v1.json](../public/assets/ports/arduino-native/materials-v1.json), [public/assets/ports/native-gameplay-v5.json](../public/assets/ports/native-gameplay-v5.json).

Contrôles liés : [smoke-ballz.mjs](../scripts/smoke-ballz.mjs), [smoke-archive-cup.mjs](../scripts/smoke-archive-cup.mjs), [native-gameplay.test.mjs](../test/native-gameplay.test.mjs), [smoke-native-gameplay.mjs](../scripts/smoke-native-gameplay.mjs), [smoke-native-gameplay-lifecycle.mjs](../scripts/smoke-native-gameplay-lifecycle.mjs), [smoke-arduino-contacts.mjs](../scripts/smoke-arduino-contacts.mjs), [smoke-native-gameplay-arduino-effects.mjs](../scripts/smoke-native-gameplay-arduino-effects.mjs).

<a id="archive-census-10"></a>
## 10. Default Terrain / Atmosphere Scene

Source : 3. Implemented legacy scene classes and modes, ligne 72 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** L’observatoire expose les courbes jour/nuit ; les scènes Impreza reprennent des terrains sources. Ce sont des sous-ensembles identifiés.

- Accueil → Archives — `archive-day-night-rig` ; [branchement](../src/main.ts).
- Accueil → Archives → Impreza — [?app=impreza](https://graphysx.specialblend.ca/?app=impreza) ; [branchement](../src/main.ts).

À poursuivre : CLDefaultScene reçoit quatre chemins vides dans NO_SCENE et son Render est vide. Les scènes de véhicule restent la référence pour l’eau, sa réflexion et sa réfraction.

Implémentation / données : [src/archive-day-night-scene.ts](../src/archive-day-night-scene.ts), [src/impreza-scene.ts](../src/impreza-scene.ts).

Contrôles liés : [smoke-day-night.mjs](../scripts/smoke-day-night.mjs), [smoke-impreza.mjs](../scripts/smoke-impreza.mjs).

<a id="archive-census-11"></a>
## 11. BallZ Scene

Source : 3. Implemented legacy scene classes and modes, ligne 73 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les courses BallZ et la visite Atmel Slide1 sont accessibles séparément. Le premier banc C++ retrouve aussi la composition de la révision sœur, avec cubes de référence, plaque Finish, piles, avion et planètes. Le premier banc retrouve le suivi de la bille et la fonction R de relevé : ajout de son point actuel, annulation, sauvegarde Studio et export du fichier Anneaux.xml avec le repère natif. Le banc permet maintenant de jouer en session libre. Chaque anneau rapporte un point. Le contact avec la plaque Finish compte un tour et replace la bille au départ avec le score acquis.

- Accueil → Jeux / BallZ / Archive Cup — `archive-ballz-level1` ; [branchement](../src/main.ts).
- Accueil → Archives → Pistes BallZ — [?app=tracks](https://graphysx.specialblend.ca/?app=tracks) ; [branchement](../src/main.ts).
- Archives → BallZ2015 · le premier banc C++ → Studio — `archive-ballz2015-early` ; [branchement](../src/main.ts).

À poursuivre : Ne pas confondre la classe BallZ générique, les arènes ASCII et les maquettes sans règles terminées. Le modèle bush1.X et certains callbacks spécifiques de cette première version restent à établir. Le pas Newton, les médias propres à cette version et la réception sur manette restent à qualifier.

Implémentation / données : [src/ballz-level-scene.ts](../src/ballz-level-scene.ts), [src/archive-ballz-tracks-scene.ts](../src/archive-ballz-tracks-scene.ts), [src/ballz2015-early-scene.ts](../src/ballz2015-early-scene.ts), [src/content/ballz2015-early.json](../src/content/ballz2015-early.json), [docs/BALLZ2015_EARLY_REVIVAL.md](../docs/BALLZ2015_EARLY_REVIVAL.md), [src/archive-workbench.ts](../src/archive-workbench.ts).

Contrôles liés : [smoke-ballz-tracks.mjs](../scripts/smoke-ballz-tracks.mjs), [smoke-ballz-tracks-lifecycle.mjs](../scripts/smoke-ballz-tracks-lifecycle.mjs), [smoke-ballz2015-early.mjs](../scripts/smoke-ballz2015-early.mjs), [vendor-ballz2015-early.mjs](../scripts/vendor-ballz2015-early.mjs), [gate-world1-revival.test.mjs](../test/gate-world1-revival.test.mjs).

<a id="archive-census-12"></a>
## 12. Car Scene

Source : 3. Implemented legacy scene classes and modes, ligne 74 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les mondes Atmel/RacinX et l’Impreza TVM à quatre roues sont accessibles et éditables. L’eau de RacinX retrouve son plan de 4 096 unités et la carte DUDV mesurée dans TV3D. Les commandes donnent priorité à ↑ et ← et reprennent le frein arrière Ctrl droit d’Atmel. Dans le dépôt, quatre autres véhicules roulent sur les cinq modules et le terrain de terrain.dbo ou sur le relief OBJ seul. Les 661 triangles de FreeCar correspondent à la Primera. Le Garage propose aussi le tour chronométré sur la Piste Ovale du prototype Web. Sur les tremplins et dans la vallée, la balade libre côtoie deux contre-la-montre Web avec six et onze portes, huit records locaux et reprise des parcours dans le Studio. Les duels Web sur ces trois parcours ajoutent un rival sur quatre roues, le suivi des portes par voiture et des records de victoire séparés. TOOLS ouvre le lancement CarX d’Atmel. Le Garage RacinX rejoue le message Alouette et la matrice TV3D de l’Impreza sur un canal local. P redresse l’Impreza sur place et O la replace à l’origine. C active la poursuite relative au châssis avec le champ de 45°.

- Accueil → Archives → Impreza → Atmel, RacinX, Les tremplins, La vallée ou Piste Ovale → Studio — [?app=impreza](https://graphysx.specialblend.ca/?app=impreza) ; [branchement](../src/main.ts).

À poursuivre : Les pneus et le solveur utilisent Rapier. Les dix InitSound sont vides et les appels réseau de RacinX sont commentés. Le chargeur historique des quatre voitures du dépôt et du DBO reste à retrouver. Leur conduite est une adaptation Web. La réponse exacte du suivi TV3D sur le châssis et du reset Newton reste à mesurer.

Implémentation / données : [src/impreza-scene.ts](../src/impreza-scene.ts), [src/racinx-oval.ts](../src/racinx-oval.ts), [src/impreza-app.ts](../src/impreza-app.ts), [src/motor-park.ts](../src/motor-park.ts), [src/content/motor-park.json](../src/content/motor-park.json), [scripts/vendor-motor-park.mjs](../scripts/vendor-motor-park.mjs), [scripts/motor-park-dbo.mjs](../scripts/motor-park-dbo.mjs), [src/garage-records.ts](../src/garage-records.ts), [src/garage-duel.ts](../src/garage-duel.ts), [src/garage-driver.ts](../src/garage-driver.ts), [src/racinx-link.ts](../src/racinx-link.ts), [src/cubx-atmel-app.ts](../src/cubx-atmel-app.ts), [src/agent-world-runtime.ts](../src/agent-world-runtime.ts).

Contrôles liés : [smoke-impreza.mjs](../scripts/smoke-impreza.mjs), [smoke-archive-courses.mjs](../scripts/smoke-archive-courses.mjs), [smoke-motor-park.mjs](../scripts/smoke-motor-park.mjs), [motor-park.test.mjs](../test/motor-park.test.mjs), [smoke-motor-rally.mjs](../scripts/smoke-motor-rally.mjs), [smoke-garage-duel.mjs](../scripts/smoke-garage-duel.mjs), [impreza-worlds.test.mjs](../test/impreza-worlds.test.mjs), [live-steering.test.mjs](../test/live-steering.test.mjs).

<a id="archive-census-13"></a>
## 13. Skybox Selector

Source : 3. Implemented legacy scene classes and modes, ligne 75 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les cinq cubes sources, leurs panoramas et le clic/zoom sont accessibles depuis Archives et dans le Studio ; le ciel choisi est conservé dans le document et transmis explicitement au garage. La caméra s’approche du centre à la vitesse progressive mesurée dans TV3D et passe au panorama au contact de la boîte. CubXSolution cumule 0,1° par image.

- Archives → Les cinq ciels → Studio — [?app=sky-selector](https://graphysx.specialblend.ca/?app=sky-selector) ; [branchement](../src/main.ts).

À poursuivre : Le cadrage initial, la cadence de référence de 60 images/s et le passage sans zoom en mode mouvement réduit sont adaptés au Web. Les faces de Lost Valley gardent la correction historique. Comparer le rendu des ciels.

Implémentation / données : [src/archive-selectors-app.ts](../src/archive-selectors-app.ts), [src/archive-selectors-scene.ts](../src/archive-selectors-scene.ts), [public/assets/ports/archive-selectors-v3.json](../public/assets/ports/archive-selectors-v3.json), [docs/SELECTORS_REVIVAL.md](../docs/SELECTORS_REVIVAL.md), [src/tv3d-camera.ts](../src/tv3d-camera.ts).

Contrôles liés : [archive-selectors.test.mjs](../test/archive-selectors.test.mjs), [smoke-archive-selectors.mjs](../scripts/smoke-archive-selectors.mjs), [smoke-archive-selectors-lifecycle.mjs](../scripts/smoke-archive-selectors-lifecycle.mjs), [probe-archive-host.cs](../scripts/probe-archive-host.cs), [tv3d-camera.json](../test/fixtures/revival/tv3d-camera.json).

<a id="archive-census-14"></a>
## 14. Car Selector

Source : 3. Implemented legacy scene classes and modes, ligne 76 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Le Garage présente l’Impreza, sa chute et les reflets animés. La visite Relief TV3D reprend les 10 201 hauteurs d’origine, les diagonales mesurées et la caméra C++. Les deux visites s’ouvrent dans le Studio.

- Archives → Garage Impreza → Studio — [?app=car-selector](https://graphysx.specialblend.ca/?app=car-selector) ; [branchement](../src/main.ts).

À poursuivre : Le callback de sélection du C++ était vide. Le mélange WebGL et le relief de présentation sont adaptés. La parité des pneus et des vitres reste à mesurer.

Implémentation / données : [src/archive-selectors-app.ts](../src/archive-selectors-app.ts), [src/archive-selectors-scene.ts](../src/archive-selectors-scene.ts), [public/assets/ports/archive-selectors-v3.json](../public/assets/ports/archive-selectors-v3.json), [docs/SELECTORS_REVIVAL.md](../docs/SELECTORS_REVIVAL.md).

Contrôles liés : [archive-selectors.test.mjs](../test/archive-selectors.test.mjs), [smoke-archive-selectors.mjs](../scripts/smoke-archive-selectors.mjs), [smoke-archive-selectors-lifecycle.mjs](../scripts/smoke-archive-selectors-lifecycle.mjs).

<a id="archive-census-15"></a>
## 15. CubX Hub World

Source : 3. Implemented legacy scene classes and modes, ligne 77 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** L’accueil Atmel reprend l’horloge, les horaires et les voyants simulés. Un transfert Web prépare les deux horaires pour la carte RTC virtuelle. L’atelier permet de parcourir les 16 animations et de composer du texte avec les 36 caractères. Le Studio reçoit une animation, une pose ou le texte seul. SYSTEM lance Explosion1.TVP au soleil et le bouton en marbre ajoute les plaques dans l’accueil. La rotation d’attente suit les trois axes du constructeur. Le soleil de CubX ouvre le biplan dans le Studio avec la caméra de poursuite Atmel. L’accueil complet retrouve Clear Night, Lost Valley et le cycle de 43,2 secondes. L’eau occupe le terrain à Y=2,55 avec les reflets et la réfraction. Le Studio conserve la phase au transfert. Les quatre horaires se règlent sur les modèles 3D avec les flèches, le curseur, le plus, le moins et la validation. Le Web étend les actions de LightTimeOn aux trois autres afficheurs et limite les chiffres aux heures valides.

- Accueil → Archives → CubZ → accueil Atmel ou Atelier CubX — [?app=cubx](https://graphysx.specialblend.ca/?app=cubx) ; [branchement](../src/main.ts).

À poursuivre : Retrouver les appels des huit études et de WriteString dans un hôte. Confirmer le transport des programmes et la réception sur carte. Comparer le mélange des deux ciels, l’orbite solaire et les reflets de CubX avec TV3D.

Implémentation / données : [src/cubx-atmel-scene.ts](../src/cubx-atmel-scene.ts), [src/cubx-workshop-scene.ts](../src/cubx-workshop-scene.ts), [src/cubx-workshop-app.ts](../src/cubx-workshop-app.ts), [src/content/cubx-font.json](../src/content/cubx-font.json), [src/cubx-atmel-app.ts](../src/cubx-atmel-app.ts), [src/notes-block.ts](../src/notes-block.ts), [src/atmel-atmosphere.ts](../src/atmel-atmosphere.ts), [src/cubx-clock-controls.ts](../src/cubx-clock-controls.ts).

Contrôles liés : [smoke-cubx-atmel.mjs](../scripts/smoke-cubx-atmel.mjs), [smoke-device-replay.mjs](../scripts/smoke-device-replay.mjs), [smoke-cubx-workshop.mjs](../scripts/smoke-cubx-workshop.mjs), [cubx-workshop.test.mjs](../test/cubx-workshop.test.mjs), [audit-atmel-welcome.mjs](../scripts/audit-atmel-welcome.mjs), [cubx-atmel.test.mjs](../test/cubx-atmel.test.mjs), [vendor-cubx-atmel.mjs](../scripts/vendor-cubx-atmel.mjs).

<a id="archive-census-16"></a>
## 16. CubZ Animated Cube Menu

Source : 3. Implemented legacy scene classes and modes, ligne 78 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Le menu CubZ garde la rotation centrale et 32 touches Web sur ses panneaux. Le bouton de retour utilise le maillage fleche.TVM et reprend le rôle de la flèche Atmel.

- Accueil → Archives → CubZ — [?app=cubx](https://graphysx.specialblend.ca/?app=cubx) ; [branchement](../src/main.ts).

À poursuivre : Retrouver les modèles Btn1.tvm à Btn32.tvm et BtnExit.tvm. CubZ est resté une maquette avec des touches sans action. Reprendre les liens de clic établis par les sources. Les neuf commits Azure sont déjà dans la copie locale examinée.

Implémentation / données : [src/cubz-menu-scene.ts](../src/cubz-menu-scene.ts), [src/cubz-menu-app.ts](../src/cubz-menu-app.ts).

Contrôles liés : [smoke-cubz-menu.mjs](../scripts/smoke-cubz-menu.mjs), [smoke-cubz-buttons.mjs](../scripts/smoke-cubz-buttons.mjs), [smoke-cubz-studio-framing.mjs](../scripts/smoke-cubz-studio-framing.mjs), [smoke-cubz-storage.mjs](../scripts/smoke-cubz-storage.mjs).

<a id="archive-census-17"></a>
## 17. FlightX Pipe Flight

Source : 3. Implemented legacy scene classes and modes, ligne 79 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** FlightX offre vol libre, portes, chrono et tours ; les pistes actuelles restent distinctes de la composition C++. La visite source reproduit les rotations combinées mesurées dans TV3D en un et soixante pas. Pipe Loop restitue les 14 portes du prototype Web. Le soleil de CubX et Piloter · Atmel ouvrent le biplan dans le Studio avec la caméra de poursuite Atmel. Les deux poses C++ et le vol Atmel appliquent les 10 unités/s déduites de MoveRelative et de l’échelle 1/100. La visite guidée conserve 18 unités/s. Le piqué accentué est disponible au toucher. À la vitesse 1000, TV3D rejoint le nouvel offset dès le premier appel sur les seize poses observées. Deux courses Web font survoler les tremplins de terrain.dbo et les crêtes de RecTrack5.dds avec 10 et 13 portes. Les parcours sont éditables et rejouables depuis le Studio. Le vol Atmel reprend la phase du ciel de CubX et poursuit le cycle de 43,2 secondes.

- Accueil → Archives → FlightX — [?app=flightx](https://graphysx.specialblend.ca/?app=flightx) ; [branchement](../src/main.ts).

À poursuivre : Tracés C++ non attestés, pilotage et réception humaine des modes. Le cadrage mobile éloigne la caméra le long du même axe. Mesurer directement le déplacement du maillage TV3D aux deux échelles sur un appareil Direct3D 9 fonctionnel.

Implémentation / données : [src/flightx-app.ts](../src/flightx-app.ts), [src/flightx-courses.ts](../src/flightx-courses.ts), [src/pipe-loop.ts](../src/pipe-loop.ts), [src/flightx-revival.ts](../src/flightx-revival.ts), [src/archive-workbench.ts](../src/archive-workbench.ts), [src/cubx-atmel-app.ts](../src/cubx-atmel-app.ts), [src/flightx-landscapes.ts](../src/flightx-landscapes.ts), [src/flightx-records.ts](../src/flightx-records.ts), [src/atmel-atmosphere.ts](../src/atmel-atmosphere.ts).

Contrôles liés : [smoke-flightx.mjs](../scripts/smoke-flightx.mjs), [probe-flightx-tv3d.cs](../scripts/probe-flightx-tv3d.cs), [smoke-archive-courses.mjs](../scripts/smoke-archive-courses.mjs), [smoke-flightx-modes.mjs](../scripts/smoke-flightx-modes.mjs), [smoke-cubx-atmel.mjs](../scripts/smoke-cubx-atmel.mjs), [flightx-source.test.mjs](../test/flightx-source.test.mjs), [probe-archive-host.cs](../scripts/probe-archive-host.cs), [tv3d-camera.json](../test/fixtures/revival/tv3d-camera.json), [smoke-flightx-landscapes.mjs](../scripts/smoke-flightx-landscapes.mjs), [agent-world-bridge-live.test.mjs](../test/agent-world-bridge-live.test.mjs).

<a id="archive-census-18"></a>
## 18. Notes Manager

Source : 3. Implemented legacy scene classes and modes, ligne 80 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Le bloc spatial de cinquante plaques et l’ajout séquentiel fonctionnent en v2. Le bouton en marbre et les plaques sont aussi accessibles depuis l’accueil Atmel. Le Studio conserve leur état.

- Accueil → Archives — `archive-notes` ; [branchement](../src/main.ts).
- Accueil → Archives → CubZ → accueil Atmel → Bloc-notes — [?app=cubx](https://graphysx.specialblend.ca/?app=cubx) ; [branchement](../src/main.ts).

À poursuivre : NoteMgrGUI.cpp référence NoteWnd et QuitBtn. Retrouver la disposition CEGUI et les éventuelles opérations de texte, édition, suppression ou persistance.

Implémentation / données : [src/archive-worlds.ts](../src/archive-worlds.ts), [src/notes-block.ts](../src/notes-block.ts), [src/cubx-atmel-scene.ts](../src/cubx-atmel-scene.ts), [src/cubx-atmel-app.ts](../src/cubx-atmel-app.ts).

Contrôles liés : [smoke-archive-worlds.mjs](../scripts/smoke-archive-worlds.mjs), [smoke-cubx-atmel.mjs](../scripts/smoke-cubx-atmel.mjs), [audit-atmel-welcome.mjs](../scripts/audit-atmel-welcome.mjs), [cubx-atmel.test.mjs](../test/cubx-atmel.test.mjs).

<a id="archive-census-19"></a>
## 19. CubX Screensaver

Source : 3. Implemented legacy scene classes and modes, ligne 81 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** L’accueil Atmel reprend les six délais, la pose fixe à 5° mesurée dans TV3D et le réveil sur mouvement. La balade Web à 5°/s est optionnelle. La rotation indépendante des cubes reprend les 20°/s par axe et le calcul yaw/pitch/roll TV3D.

- Archives → CubZ → accueil Atmel → Économiseur — [?app=cubx](https://graphysx.specialblend.ca/?app=cubx) ; [branchement](../src/main.ts).

À poursuivre : Rechercher une liaison de CubXScreensaver.tva à ce constructeur. Le cadrage Web décale ensemble l’œil et la cible pour dégager le panneau.

Implémentation / données : [src/cubx-atmel-scene.ts](../src/cubx-atmel-scene.ts), [src/cubx-atmel-app.ts](../src/cubx-atmel-app.ts), [src/tv3d-camera.ts](../src/tv3d-camera.ts).

Contrôles liés : [smoke-cubx-atmel.mjs](../scripts/smoke-cubx-atmel.mjs), [audit-atmel-welcome.mjs](../scripts/audit-atmel-welcome.mjs), [cubx-atmel.test.mjs](../test/cubx-atmel.test.mjs), [probe-flightx-tv3d.cs](../scripts/probe-flightx-tv3d.cs), [probe-archive-host.cs](../scripts/probe-archive-host.cs), [tv3d-camera.json](../test/fixtures/revival/tv3d-camera.json).

<a id="archive-census-20"></a>
## 20. Input & Device Lab

Source : 3. Implemented legacy scene classes and modes, ligne 90 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les six profils du laboratoire sont accessibles en simulation dans Archives. SerialComm et ArduinoCtrl rejouent des échanges importables pas à pas. La carte RTC rejoue le ping et les huit alarmes du firmware retrouvé avec les horaires de CubX en option. Le banc 3D conserve un instantané éditable et sauvegardable dans le Studio. PhysX Robot simule la sortie de test A5 et le servo du sonar (commande 11). La scène conserve l’angle et la couleur du témoin.

- Accueil → Archives → Laboratoire · entrées et appareils → Studio — [?app=device-lab](https://graphysx.specialblend.ca/?app=device-lab) ; [branchement](../src/main.ts).

À poursuivre : Qualifier la réception physique, le firmware COMOK exact, le circuit Atmel, les timings et la mécanique. Les anciennes alarmes par paires et les réponses synthétiques du prototype Web restent identifiées.

Implémentation / données : [src/input-device-lab.ts](../src/input-device-lab.ts), [src/device-replay.ts](../src/device-replay.ts), [src/device-replay-panel.ts](../src/device-replay-panel.ts), [src/device-lab-unity-app.ts](../src/device-lab-unity-app.ts), [src/device-lab-input.ts](../src/device-lab-input.ts), [src/device-lab-app.ts](../src/device-lab-app.ts), [src/device-lab-scene.ts](../src/device-lab-scene.ts), [src/atmel-rtc.ts](../src/atmel-rtc.ts), [src/content/atmel-rtc-source.json](../src/content/atmel-rtc-source.json), [public/assets/ports/device-lab.json](../public/assets/ports/device-lab.json).

Contrôles liés : [device-lab.test.mjs](../test/device-lab.test.mjs), [device-replay.test.mjs](../test/device-replay.test.mjs), [smoke-device-replay.mjs](../scripts/smoke-device-replay.mjs), [audit-atmel-rtc.mjs](../scripts/audit-atmel-rtc.mjs), [smoke-device-lab.mjs](../scripts/smoke-device-lab.mjs).

<a id="archive-census-21"></a>
## 21. Three.js Playground

Source : 3. Implemented legacy scene classes and modes, ligne 96 du recensement. État daté : `RESTORED`.

**Aujourd’hui : destination actuelle, avec limites explicites.** La composition Playground, ses vrais modèles, textures, déformations et animations est un document v2. Sillage est un jeu Web indépendant avec le biplan, le ciel et la Terre du Playground. Ses trois parcours ont 8, 12 et 16 portes modifiables dans le Studio.

- Accueil → Archives → Playground — [?app=playground](https://graphysx.specialblend.ca/?app=playground) ; [branchement](../src/main.ts).
- Jeux → Sillage · Playground — [?app=sillage](https://graphysx.specialblend.ca/?app=sillage) ; [branchement](../src/main.ts).
- Accueil → Jeux — `archive-sillage` ; [branchement](../src/main.ts).

À poursuivre : Rendu historique pixel pour pixel non certifié ; les adaptations caméra/lumière et contrôles optionnels sont documentées.

Implémentation / données : [src/archive-playground-scene.ts](../src/archive-playground-scene.ts), [src/sillage-scene.ts](../src/sillage-scene.ts), [src/sillage-app.ts](../src/sillage-app.ts).

Contrôles liés : [smoke-revival-playground.mjs](../scripts/smoke-revival-playground.mjs), [smoke-revival-lifecycle.mjs](../scripts/smoke-revival-lifecycle.mjs), [sillage.test.mjs](../test/sillage.test.mjs), [smoke-sillage.mjs](../scripts/smoke-sillage.mjs), [smoke-arcade-tour.mjs](../scripts/smoke-arcade-tour.mjs).

<a id="archive-census-22"></a>
## 22. BallZ / Blender Level 1 Prototype

Source : 3. Implemented legacy scene classes and modes, ligne 97 du recensement. État daté : `RESTORED`.

**Aujourd’hui : destination actuelle, avec limites explicites.** La surface Blender complète est visitable : 33984 sommets évalués /11328 triangles, coordonnées natives, caméra et lampe d’origine adaptées, accès au Studio. Distinct des autres Level1. Le logement Tex est vide dans le .blend original.

- Archives → Level1 Blender → Studio — [?app=blender-level1](https://graphysx.specialblend.ca/?app=blender-level1) ; [branchement](../src/main.ts).

À poursuivre : Rendu Blender Internal et composition ou contrôleur de jeu sans équivalence établie.

Implémentation / données : [src/archive-prototypes-scene.ts](../src/archive-prototypes-scene.ts), [src/archive-prototypes-app.ts](../src/archive-prototypes-app.ts), [public/assets/ports/archive-prototypes.json](../public/assets/ports/archive-prototypes.json).

Contrôles liés : [archive-prototypes.test.mjs](../test/archive-prototypes.test.mjs), [smoke-archive-prototypes.mjs](../scripts/smoke-archive-prototypes.mjs), [smoke-archive-prototypes-lifecycle.mjs](../scripts/smoke-archive-prototypes-lifecycle.mjs), [inspect-blender-media.py](../scripts/inspect-blender-media.py).

<a id="archive-census-23"></a>
## 23. Maison Explorer

Source : 3. Implemented legacy scene classes and modes, ligne 98 du recensement. État daté : `RESTORED`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les compositions Maison et Cuisine conservent leurs pièces et passent au Studio. La visite Cuisine donne accès à sa photo de référence d’origine retrouvée dans le Datalake.

- Accueil → Archives → Maison & Cuisine — [?app=maison](https://graphysx.specialblend.ca/?app=maison) ; [branchement](../src/main.ts).

À poursuivre : Caméra de visite/éclairage actuels ; garder l’étude de volumes distincte des compositions retrouvées.

Implémentation / données : [src/archive-worlds.ts](../src/archive-worlds.ts), [src/maison-app.ts](../src/maison-app.ts), [src/maison-app.ts](../src/maison-app.ts), [scripts/fixtures/prototypes/cuisine-reference.json](../scripts/fixtures/prototypes/cuisine-reference.json).

Contrôles liés : [smoke-maison.mjs](../scripts/smoke-maison.mjs), [inspect-blender-media.py](../scripts/inspect-blender-media.py).

<a id="archive-census-24"></a>
## 24. Unity Arena Archive

Source : 3. Implemented legacy scene classes and modes, ligne 99 du recensement. État daté : `RESTORED`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Le maillage OBJ et l’atlas Unity Arena restent visitables dans leur scène sans jeu. Deux chasses Web séparées dans ZombieKiller utilisent le même modèle pour le rendu et les collisions. Rebond propose un match de palet en cinq buts contre la machine ou à deux, avec retour au Studio.

- Accueil → Archives — `archive-unity-arena` ; [branchement](../src/main.ts).
- Jeux → ZombieKiller → La percée ou Le siège — [?app=zombiekiller](https://graphysx.specialblend.ca/?app=zombiekiller) ; [branchement](../src/main.ts).
- Jeux → Rebond · Unity Arena — [?app=rebond](https://graphysx.specialblend.ca/?app=rebond) ; [branchement](../src/main.ts).

À poursuivre : Rendu/éclairage du moteur Unity adaptés.

Implémentation / données : [src/archive-worlds.ts](../src/archive-worlds.ts), [src/zombiekiller-scene.ts](../src/zombiekiller-scene.ts), [src/zombiekiller-app.ts](../src/zombiekiller-app.ts), [src/rebond-scene.ts](../src/rebond-scene.ts), [src/rebond-app.ts](../src/rebond-app.ts).

Contrôles liés : [smoke-archive-worlds.mjs](../scripts/smoke-archive-worlds.mjs), [smoke-octagon-hunts.mjs](../scripts/smoke-octagon-hunts.mjs), [hunt.test.mjs](../test/hunt.test.mjs), [rebond.test.mjs](../test/rebond.test.mjs), [smoke-rebond.mjs](../scripts/smoke-rebond.mjs), [smoke-arcade-tour.mjs](../scripts/smoke-arcade-tour.mjs).

<a id="archive-census-25"></a>
## 25. Archive Level 1 — ASCII

Source : 4. Authored BallZ arenas, ligne 105 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** ArduinoGUI sur la grille ClearBlue de 106 blocs T. La bille peut sortir par les bords ouverts. Le sélecteur, les jetons, le suivi, les tours continus et le score par pourcentage sont distincts du défi Archive Cup.

- Accueil → Jeux / BallZ / Archive Cup — `archive-ballz-level1` ; [branchement](../src/main.ts).
- Jeux ou Archives → Petits jeux → ArduinoGUI Level 1 — [?app=native-games](https://graphysx.specialblend.ca/?app=native-games) ; [branchement](../src/main.ts).

À poursuivre : Qualifier le suivi TV3D. Le sauvetage retrouve le retour à la piste et les pas de capture mesurés avec la chute bornée. Les tours est, ouest et diagonal se terminent sous Newton et Rapier avec les mêmes points de souris. Le rejeu ouest atteint 37,92 s contre 38,02 s sous Newton et son écart RMS descend à 0,29 unité. Le diagonal atteint 29,75 s contre 29,87 s.

Implémentation / données : [src/archive-ballz-levels.ts](../src/archive-ballz-levels.ts), [src/native-games-scene.ts](../src/native-games-scene.ts), [src/arduino-native-scene.ts](../src/arduino-native-scene.ts), [src/native-games-app.ts](../src/native-games-app.ts), [src/ballz-play.ts](../src/ballz-play.ts), [src/content/arduino-arenas.json](../src/content/arduino-arenas.json), [public/assets/ports/native-gameplay-v5.json](../public/assets/ports/native-gameplay-v5.json), [docs/NATIVE_GAMEPLAY_REVIVAL.md](../docs/NATIVE_GAMEPLAY_REVIVAL.md).

Contrôles liés : [smoke-archive-levels.mjs](../scripts/smoke-archive-levels.mjs), [smoke-archive-cup.mjs](../scripts/smoke-archive-cup.mjs), [native-gameplay.test.mjs](../test/native-gameplay.test.mjs), [smoke-native-gameplay.mjs](../scripts/smoke-native-gameplay.mjs), [smoke-native-gameplay-lifecycle.mjs](../scripts/smoke-native-gameplay-lifecycle.mjs), [smoke-native-gameplay-arduino-effects.mjs](../scripts/smoke-native-gameplay-arduino-effects.mjs), [native-gameplay-composition.test.mjs](../test/native-gameplay-composition.test.mjs), [vendor-arduino-native.py](../scripts/vendor-arduino-native.py).

<a id="archive-census-26"></a>
## 26. Archive Level 2 — ASCII

Source : 4. Authored BallZ arenas, ligne 106 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** ArduinoGUI sur 140 blocs Z sous LostValley. Les dix humains se déplacent sans foule supplémentaire. Leurs chocs avec la bille reprennent l’inertie de PhysGeom, le rebond Newton et le frottement calibré sur les contacts simultanés et en chaîne. Le choc à trois reprend l’amortissement angulaire Newton. Le sélecteur, le HUD de jetons et les tours continus avec score et suivi sont séparés de la Cup.

- Accueil → Jeux / BallZ / Archive Cup — `archive-ballz-level2` ; [branchement](../src/main.ts).
- Jeux ou Archives → Petits jeux → ArduinoGUI Level 2 — [?app=native-games](https://graphysx.specialblend.ca/?app=native-games) ; [branchement](../src/main.ts).

À poursuivre : Les chocs simultanés et en chaîne retrouvent les premiers pas de contact. Le témoin décalé réagit un pas plus tôt au second impact. Le rebond au mur peut précéder Newton d’un pas et la rotation varie selon l’ordre de création des corps. Le rayon de 0,001225 unité ramène la sortie de la jonction au pas 90 comme dans Newton. Les deux tours principaux se terminent avec les mêmes points de souris.

Implémentation / données : [src/archive-ballz-levels.ts](../src/archive-ballz-levels.ts), [src/native-games-scene.ts](../src/native-games-scene.ts), [src/arduino-native-scene.ts](../src/arduino-native-scene.ts), [src/native-games-app.ts](../src/native-games-app.ts), [src/ballz-play.ts](../src/ballz-play.ts), [src/content/arduino-arenas.json](../src/content/arduino-arenas.json), [public/assets/ports/native-gameplay-v5.json](../public/assets/ports/native-gameplay-v5.json), [docs/NATIVE_GAMEPLAY_REVIVAL.md](../docs/NATIVE_GAMEPLAY_REVIVAL.md).

Contrôles liés : [smoke-archive-levels.mjs](../scripts/smoke-archive-levels.mjs), [smoke-archive-cup.mjs](../scripts/smoke-archive-cup.mjs), [native-gameplay.test.mjs](../test/native-gameplay.test.mjs), [smoke-native-gameplay.mjs](../scripts/smoke-native-gameplay.mjs), [smoke-native-gameplay-lifecycle.mjs](../scripts/smoke-native-gameplay-lifecycle.mjs), [smoke-arduino-contacts.mjs](../scripts/smoke-arduino-contacts.mjs), [smoke-native-gameplay-arduino-effects.mjs](../scripts/smoke-native-gameplay-arduino-effects.mjs), [native-gameplay-composition.test.mjs](../test/native-gameplay-composition.test.mjs), [vendor-arduino-native.py](../scripts/vendor-arduino-native.py).

<a id="archive-census-27"></a>
## 27. Archive Level 3 — ASCII

Source : 4. Authored BallZ arenas, ligne 107 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** ArduinoGUI sous NightSky sur 178 plateformes et un sol carré de 20 unités. Les 20 anneaux surélevés, le saut, les portes, le score, la caméra et les lampes à portée TV3D se conservent dans le Studio. Les 1 573 commandes du tour Newton donnent un écart maximal de 0,117 unité sur la grille isolée. Les trois passages se font aux pas 399, 983 et 1 475. Les dix canettes retrouvent les axes d’inertie, le rapport de masses effectif et la réduction angulaire mesurés sur Newton. Le tour de 1 626 commandes avec la pile active passe aux pas 401, 992 et 1 526 dans Newton et 401, 1 013 et 1 502 dans Rapier. Les six témoins sur les plateformes confirment le rebond lorsque le centre est soutenu et la chute en porte-à-faux. Le seuil cinétique est adapté sur les contacts porteurs. L’ordre de chargement est stable dans les nouvelles scènes. Les essais de 3 600 pas dans quatre ordres réduisent l’écart global des hauteurs de 0,361 à 0,290 puis 0,241. Le tour retrouve 127 pas de contact et 124 avec impact et support, contre 209 et 162 dans Newton. Les quatre extraits à poses et vitesses Newton diffèrent en moyenne de 4,25 pas de contact. La réduction angulaire limite désormais aussi la pose lors des grandes rotations, avec un RMS d’orientation de 37° sur les six chocs rapides. La restitution reste à 0,4. Aucun humain dans ce profil. La Cup reste une course Web.

- Accueil → Jeux / BallZ / Archive Cup — `archive-level3-v2` ; [branchement](../src/main.ts).
- Jeux ou Archives → Petits jeux → ArduinoGUI Level 3 — [?app=native-games](https://graphysx.specialblend.ca/?app=native-games) ; [branchement](../src/main.ts).

À poursuivre : Metal03_normal.bmp sans suffixe manque dans les copies et les 153 conteneurs inspectés. Le relief exact et le suivi après changement de grille restent ouverts. Les impulsions simultanées canette-bille-plateforme, certaines poussées et les poses et endormissements individuels conservent des différences mesurées. La rotation libre et la pose des chocs rapides ont été rapprochées. La position de la pile après effondrement explique encore des contacts différents durant le tour. Une ou deux canettes quittent le plateau dans les trois essais Newton, contre une à cinq dans les douze essais Rapier isolés.

Implémentation / données : [src/archive-level3-scene.ts](../src/archive-level3-scene.ts), [src/native-games-scene.ts](../src/native-games-scene.ts), [src/arduino-native-scene.ts](../src/arduino-native-scene.ts), [src/native-games-app.ts](../src/native-games-app.ts), [src/ballz-play.ts](../src/ballz-play.ts), [src/content/arduino-arenas.json](../src/content/arduino-arenas.json), [public/assets/ports/native-gameplay-v5.json](../public/assets/ports/native-gameplay-v5.json), [docs/NATIVE_GAMEPLAY_REVIVAL.md](../docs/NATIVE_GAMEPLAY_REVIVAL.md), [src/arduino-can-contacts.ts](../src/arduino-can-contacts.ts), [src/physics/rapier-physics-engine.ts](../src/physics/rapier-physics-engine.ts).

Contrôles liés : [smoke-level3.mjs](../scripts/smoke-level3.mjs), [smoke-archive-cup.mjs](../scripts/smoke-archive-cup.mjs), [native-gameplay.test.mjs](../test/native-gameplay.test.mjs), [smoke-native-gameplay.mjs](../scripts/smoke-native-gameplay.mjs), [smoke-native-gameplay-lifecycle.mjs](../scripts/smoke-native-gameplay-lifecycle.mjs), [smoke-arduino-contacts.mjs](../scripts/smoke-arduino-contacts.mjs), [smoke-native-gameplay-arduino-effects.mjs](../scripts/smoke-native-gameplay-arduino-effects.mjs), [native-gameplay-composition.test.mjs](../test/native-gameplay-composition.test.mjs), [vendor-arduino-native.py](../scripts/vendor-arduino-native.py), [arduino-coke-contacts.json](../scripts/fixtures/arduino-coke-contacts.json), [arduino-can-platform.json](../scripts/fixtures/arduino-can-platform.json), [arduino-coupled-contacts.json](../scripts/fixtures/arduino-coupled-contacts.json), [arduino-coupled-replay.mjs](../scripts/arduino-coupled-replay.mjs), [arduino-level3-coke-lap.json](../scripts/fixtures/arduino-level3-coke-lap.json).

<a id="archive-census-28"></a>
## 28. BallZ18 Level 01 — AI Circuit

Source : 4. Authored BallZ arenas, ligne 108 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Circuit Level01 v2 accessible depuis Jeux/Archives : huit objets Blender à pivots natifs, cage FBX2018, départs sérialisés, trajectoire BallAI à sept points, sons et compte à rebours, Studio et sauvegarde. Les deux entrées retrouvent le pas de 20 ms, les surfaces solides, le seuil de rebond, le saut sur Ground et la boîte de passage de BallAI. Le banc PhysX couvre 22 cas dont quatre approches simultanées du rival et du sol. Le seuil de rebond tient compte des deux corps. Ethan retrouve son modèle, les clips Idle et Walk, six tuiles, 29 polygones et 86 liaisons du NavMesh. Le profil Unity reprend aussi la capsule et les entrées Enemy1.

- Jeux ou Archives → BallZ18 → Ouvrir dans le Studio — [?app=ballz18](https://graphysx.specialblend.ca/?app=ballz18) ; [branchement](../src/main.ts).

À poursuivre : Comparer les contacts simultanés et rebonds successifs, le mouvement racine, les évitements et les contacts animés de la capsule dans Unity. Le ciel procédural et le shader bois restent à rapprocher. Le défi de trois tours conserve le départ verrouillé, l’arrivée corrigée et le classement Web.

Implémentation / données : [src/ballz18-scene.ts](../src/ballz18-scene.ts), [src/ballz18-app.ts](../src/ballz18-app.ts), [src/ballz18-contacts.ts](../src/ballz18-contacts.ts), [src/ballz18-character.ts](../src/ballz18-character.ts), [src/content/ballz18-character-model.json](../src/content/ballz18-character-model.json), [src/content/ballz18-navmesh.json](../src/content/ballz18-navmesh.json), [public/assets/ports/ballz18/ethan.glb](../public/assets/ports/ballz18/ethan.glb), [scripts/vendor-ballz18-character.mjs](../scripts/vendor-ballz18-character.mjs), [scripts/vendor-ballz18-navmesh.py](../scripts/vendor-ballz18-navmesh.py), [scripts/probe-ballz18-physx.cpp](../scripts/probe-ballz18-physx.cpp), [test/fixtures/ballz18/physx.json](../test/fixtures/ballz18/physx.json), [scripts/vendor-ballz18.mjs](../scripts/vendor-ballz18.mjs), [public/assets/ports/archive-ballz18.json](../public/assets/ports/archive-ballz18.json), [docs/BALLZ18_REVIVAL.md](../docs/BALLZ18_REVIVAL.md).

Contrôles liés : [ballz18.test.mjs](../test/ballz18.test.mjs), [ballz18-contacts.test.mjs](../test/ballz18-contacts.test.mjs), [audit-ballz18-contacts.mjs](../scripts/audit-ballz18-contacts.mjs), [smoke-ballz18-contacts.mjs](../scripts/smoke-ballz18-contacts.mjs), [torque-waypoints.test.mjs](../test/torque-waypoints.test.mjs), [smoke-ballz18.mjs](../scripts/smoke-ballz18.mjs), [smoke-ballz18-lifecycle.mjs](../scripts/smoke-ballz18-lifecycle.mjs).

<a id="archive-census-29"></a>
## 29. Suzanne 1

Source : 4. Authored BallZ arenas, ligne 109 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Le profil Scene3D de Suzanne 1 porte les deux anneaux parmi quinze, le HUD, la caméra, le tracé du dernier tour et le vol d’AirplaneLP sur le trajet StockRoom avec l’avance et la visée mesurées dans TV3D. La bille SuperCage roule au clic maintenu, saute depuis le sol et retrouve le rebond, le glissement et l’inertie mesurés avec Newton. Les murs ASCII sont fixes. Le Studio conserve ces réglages. Deux acteurs CubX retrouvent leurs cases ASCII et leur boucle TVA mesurée. L’enveloppe physique issue des 9 202 triangles, le sol épais et la limite de rotation du Newton archivé sont vérifiés sur les contacts extrêmes. Le suivi sur cinq secondes réduit l’erreur RMS de position de 1,218 à 0,193 unité. L’étude Studio ouvre également Suzanne1.xml et sa sauvegarde avec Airplane.x, le panneau Zack, PistonTrigger et FinishLine. La composition Suzanne1.xml V1_0 de la sauvegarde ouvre les huit objets, les sept modèles X, leurs matières et leurs colliders. La couche de nuages des cinq planètes Scene3D utilise désormais la couverture alpha issue de la carte StockRoom.

- Accueil → Jeux / BallZ / Archive Cup — `archive-suzanne1` ; [branchement](../src/main.ts).
- Jeux ou Archives → Petits jeux · les versions d’origine — [?app=native-games](https://graphysx.specialblend.ca/?app=native-games) ; [branchement](../src/main.ts).
- Archives → Mondes XML → Scènes StockRoom et BallZ2015 — [?app=xml-worlds](https://graphysx.specialblend.ca/?app=xml-worlds) ; [branchement](../src/archive-xml-worlds-app.ts).

À poursuivre : Le premier contact ou son absence concorde dans 25 essais. Affiner l’impulsion au sol de l’avion, les chocs de queue et de travers, la rotation pendant le choc et les contacts successifs. Les modes TODO restent documentés.

Implémentation / données : [src/archive-suzanne1-scene.ts](../src/archive-suzanne1-scene.ts), [src/native-games-scene.ts](../src/native-games-scene.ts), [src/suzanne-airplane-scene.ts](../src/suzanne-airplane-scene.ts), [public/assets/ports/native-gameplay-v2.json](../public/assets/ports/native-gameplay-v2.json), [src/scene3d-cubx-scene.ts](../src/scene3d-cubx-scene.ts), [src/scene3d-contacts.ts](../src/scene3d-contacts.ts), [src/scene3d-host-scene.ts](../src/scene3d-host-scene.ts), [src/content/suzanne-airframe-faces.json](../src/content/suzanne-airframe-faces.json), [src/physics/rapier-physics-engine.ts](../src/physics/rapier-physics-engine.ts), [src/agent-world-legacy-xml.ts](../src/agent-world-legacy-xml.ts), [src/stockroom-scenes.ts](../src/stockroom-scenes.ts), [src/content/stockroom-scenes.json](../src/content/stockroom-scenes.json), [scripts/vendor-stockroom-scenes.mjs](../scripts/vendor-stockroom-scenes.mjs), [docs/STOCKROOM_SCENES_REVIVAL.md](../docs/STOCKROOM_SCENES_REVIVAL.md), [docs/BALLZ2015_ACTOR_LEVEL_REVIVAL.md](../docs/BALLZ2015_ACTOR_LEVEL_REVIVAL.md), [src/scene3d-planets.ts](../src/scene3d-planets.ts), [scripts/fixtures/prototypes/archive-cloud-alpha.json](../scripts/fixtures/prototypes/archive-cloud-alpha.json).

Contrôles liés : [smoke-suzanne1.mjs](../scripts/smoke-suzanne1.mjs), [native-gameplay.test.mjs](../test/native-gameplay.test.mjs), [smoke-native-gameplay.mjs](../scripts/smoke-native-gameplay.mjs), [smoke-native-gameplay-lifecycle.mjs](../scripts/smoke-native-gameplay-lifecycle.mjs), [smoke-archive-host-recovery.mjs](../scripts/smoke-archive-host-recovery.mjs), [probe-suzanne-extremes.cpp](../scripts/probe-suzanne-extremes.cpp), [vendor-suzanne-extremes.mjs](../scripts/vendor-suzanne-extremes.mjs), [suzanne-extremes.json](../scripts/fixtures/suzanne-extremes.json), [suzanne-landing.json](../scripts/fixtures/suzanne-landing.json), [probe-suzanne-extremes.mjs](../scripts/probe-suzanne-extremes.mjs), [smoke-suzanne-contacts.mjs](../scripts/smoke-suzanne-contacts.mjs), [native-gameplay-composition.test.mjs](../test/native-gameplay-composition.test.mjs), [stockroom-recovery.test.mjs](../test/stockroom-recovery.test.mjs), [smoke-stockroom-scenes.mjs](../scripts/smoke-stockroom-scenes.mjs), [smoke-scenenet-xml.mjs](../scripts/smoke-scenenet-xml.mjs).

<a id="archive-census-30"></a>
## 30. Suzanne 2

Source : 4. Authored BallZ arenas, ligne 110 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Le profil Scene3D de Suzanne 2 retrouve le seuil de deux anneaux, le dernier tour, la bille sur B et les résultats. SuperCage roule au clic maintenu et saute depuis le sol. Les rebonds et le glissement sur les murs fixes suivent les mesures du moteur archivé. AirplaneLP suit la spline StockRoom à 5 unités source/s. Le Studio conserve le trajet, le pilotage et les contacts. Deux acteurs CubX retrouvent leurs cases ASCII et leur boucle TVA mesurée. L’enveloppe physique issue des 9 202 triangles, le sol épais et la limite de rotation du Newton archivé sont vérifiés sur les contacts extrêmes. La chute sur cinq secondes est mesurée. Suzanne2.xml est accessible dans une étude Studio avec les trois objets d’origine. BonedGate rejoue son cycle Global à 24 Hz sur un corps cinématique. Le profil Suzanne2 peut également jouer le cycle X pendant la partie. Trois études Blender apparentées, Scene1.blend1, Scene1.blend et Scene2.blend, restaurent 32 placements, 15 médias, les caméras et 552 positions animées. Le banc TV3D confirme directement la cadence de BonedGate et la correspondance de ses 200 positions. Gate1 et DoorGate partagent ses 96 sommets locaux avec leur propre clip de 250 clés. Le profil Suzanne2 utilise maintenant le maillage BonedGate à son origine native et à l’échelle 2,4, avec l’offset du GateBlock et son collider. La couche de nuages des cinq planètes Scene3D utilise désormais la couverture alpha issue de la carte StockRoom. Le chargement TV3D de BonedGate.x fournit 296 sommets, leurs normales et 188 triangles. La porte conserve son décalage local Z de −3,5. Le chargeur V1_3 sélectionne CUSTOM_MESH et lit Masse à zéro. BonedGate et l’avion du XML restent fixes. Le corps de masse 1 et l’animation X sont deux options Web.

- Accueil → Jeux / BallZ / Archive Cup — `archive-suzanne2` ; [branchement](../src/main.ts).
- Jeux ou Archives → Petits jeux · les versions d’origine — [?app=native-games](https://graphysx.specialblend.ca/?app=native-games) ; [branchement](../src/main.ts).
- Archives → Mondes XML → Scènes StockRoom et BallZ2015 — [?app=xml-worlds](https://graphysx.specialblend.ca/?app=xml-worlds) ; [branchement](../src/archive-xml-worlds-app.ts).
- Archives → Les portes de Suzanne → trois maquettes Blender — [?app=gate-studies](https://graphysx.specialblend.ca/?app=gate-studies) ; [branchement](../src/main.ts).

À poursuivre : Les contacts de l’avion en vol conservent des écarts mesurés. Le déclencheur d’origine du clip X reste à établir. Le chargeur C++/CLI retrouvé utilise des maillages sans lancer ce clip. L’exécutable exact de cette révision reste à identifier.

Implémentation / données : [src/archive-suzanne2-scene.ts](../src/archive-suzanne2-scene.ts), [src/native-games-scene.ts](../src/native-games-scene.ts), [src/suzanne-airplane-scene.ts](../src/suzanne-airplane-scene.ts), [public/assets/ports/native-gameplay-v2.json](../public/assets/ports/native-gameplay-v2.json), [src/scene3d-cubx-scene.ts](../src/scene3d-cubx-scene.ts), [src/scene3d-contacts.ts](../src/scene3d-contacts.ts), [src/scene3d-host-scene.ts](../src/scene3d-host-scene.ts), [src/content/suzanne-airframe-faces.json](../src/content/suzanne-airframe-faces.json), [src/physics/rapier-physics-engine.ts](../src/physics/rapier-physics-engine.ts), [src/agent-world-legacy-xml.ts](../src/agent-world-legacy-xml.ts), [src/stockroom-scenes.ts](../src/stockroom-scenes.ts), [src/content/stockroom-scenes.json](../src/content/stockroom-scenes.json), [scripts/vendor-stockroom-scenes.mjs](../scripts/vendor-stockroom-scenes.mjs), [docs/STOCKROOM_SCENES_REVIVAL.md](../docs/STOCKROOM_SCENES_REVIVAL.md), [src/archive-gate-studies.ts](../src/archive-gate-studies.ts), [src/archive-gate-studies-app.ts](../src/archive-gate-studies-app.ts), [src/content/blender-gate-studies.json](../src/content/blender-gate-studies.json), [docs/WORLD1_GATE_STUDIES_REVIVAL.md](../docs/WORLD1_GATE_STUDIES_REVIVAL.md), [scripts/audit-world1-gate-hosts.mjs](../scripts/audit-world1-gate-hosts.mjs), [docs/BALLZ2015_ACTOR_LEVEL_REVIVAL.md](../docs/BALLZ2015_ACTOR_LEVEL_REVIVAL.md), [src/content/ballz2015-actors.json](../src/content/ballz2015-actors.json), [docs/BALLZ2015_EARLY_REVIVAL.md](../docs/BALLZ2015_EARLY_REVIVAL.md), [src/scene3d-planets.ts](../src/scene3d-planets.ts), [scripts/fixtures/prototypes/archive-cloud-alpha.json](../scripts/fixtures/prototypes/archive-cloud-alpha.json), [public/assets/ports/suzanne2-boned-gate-tv3d-v1.json](../public/assets/ports/suzanne2-boned-gate-tv3d-v1.json), [scripts/vendor-suzanne2-gate.mjs](../scripts/vendor-suzanne2-gate.mjs).

Contrôles liés : [smoke-suzanne2.mjs](../scripts/smoke-suzanne2.mjs), [native-gameplay.test.mjs](../test/native-gameplay.test.mjs), [smoke-native-gameplay.mjs](../scripts/smoke-native-gameplay.mjs), [smoke-native-gameplay-lifecycle.mjs](../scripts/smoke-native-gameplay-lifecycle.mjs), [smoke-archive-host-recovery.mjs](../scripts/smoke-archive-host-recovery.mjs), [probe-suzanne-extremes.cpp](../scripts/probe-suzanne-extremes.cpp), [vendor-suzanne-extremes.mjs](../scripts/vendor-suzanne-extremes.mjs), [suzanne-extremes.json](../scripts/fixtures/suzanne-extremes.json), [suzanne-landing.json](../scripts/fixtures/suzanne-landing.json), [probe-suzanne-extremes.mjs](../scripts/probe-suzanne-extremes.mjs), [smoke-suzanne-contacts.mjs](../scripts/smoke-suzanne-contacts.mjs), [native-gameplay-composition.test.mjs](../test/native-gameplay-composition.test.mjs), [stockroom-recovery.test.mjs](../test/stockroom-recovery.test.mjs), [smoke-stockroom-scenes.mjs](../scripts/smoke-stockroom-scenes.mjs), [smoke-scenenet-xml.mjs](../scripts/smoke-scenenet-xml.mjs), [smoke-blender-gates.mjs](../scripts/smoke-blender-gates.mjs), [gate-world1-revival.test.mjs](../test/gate-world1-revival.test.mjs), [vendor-ballz2015-actors.mjs](../scripts/vendor-ballz2015-actors.mjs), [suzanne2-gate-mesh.csv](../scripts/fixtures/suzanne2-gate-mesh.csv), [probe-suzanne-loader.cs](../scripts/probe-suzanne-loader.cs), [probe-suzanne-gate-newton.cs](../scripts/probe-suzanne-gate-newton.cs), [world1-suzanne-room.json](../scripts/fixtures/world1-suzanne-room.json).

<a id="archive-census-31"></a>
## 31. World 1

Source : 5. BallZ world and slide concepts, ligne 125 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Level3.TVM se partitionne exactement en cinq TVM, 528 triangles, avec les UV et quatre matériaux du maître. Les modèles physiques restituent les deux trous décalés de 11,34 unités, un ascenseur de la vraie forme et son trajet Web vers le quai du core. Les six exports source et deux images d’origine restent disponibles aux scènes sauvegardées. Les deux autres exports levelhole1/2 couvrent exactement les mêmes 528 faces. Une maquette distincte du même dépôt, Level1.TVM (BallZ2015), retrouve ses 460 sommets, 276 triangles, 23 matières et trois textures dans Pistes BallZ. Le TVM Corridor d’une étude voisine est disponible avec son origine native, 12 triangles propres et sa provenance séparée. Le défi Web Les passerelles utilise cette maquette Level1.TVM et ses trois rampes. Le Studio cadre séparément la position source et le quai du trajet Web. La composition TVM indépendante reprend les cinq pièces à leur origine, sans déplacement du plateau.

- Accueil → Jeux / BallZ / Archive Cup — `archive-world1` ; [branchement](../src/main.ts).
- Archives → World1 · l’assemblage retrouvé → Modifier World1 — `archive-world1-studio` ; [branchement](../src/main.ts).
- Archives → World1 · les cinq pièces TVM → Studio — `archive-world1-tvm` ; [branchement](../src/main.ts).
- Archives → Pistes BallZ → Level 1 · BallZ2015 (étude distincte) — [?app=tracks](https://graphysx.specialblend.ca/?app=tracks) ; [branchement](../src/main.ts).
- Archives → Pistes BallZ → Level 1 · BallZ2015 → Jouer — [?app=tracks](https://graphysx.specialblend.ca/?app=tracks) ; [branchement](../src/main.ts).

À poursuivre : Les deux chargements World1LevelHole dans 3DScenes.cpp sont commentés. Les contrôleurs des autres prototypes ont un trajet carré à Y=20 ou une glissière 2:3 qui diffère de la pente mesurée du quai World1 (0,3673). Retrouver l’hôte actif, le trajet natif de World1Elevator1 et les objectifs d’époque. Les collisions et le transport jouable actuels sont documentés. Les huit copies du plateau sont identiques. TV3D confirme sa pose initiale. Le trajet du jeu reste une adaptation.

Implémentation / données : [src/archive-world1-scene.ts](../src/archive-world1-scene.ts), [src/content/world1-native-materials.json](../src/content/world1-native-materials.json), [scripts/vendor-world1-materials.mjs](../scripts/vendor-world1-materials.mjs), [docs/STOCKROOM_SCENES_REVIVAL.md](../docs/STOCKROOM_SCENES_REVIVAL.md), [src/content/world1-assembly.json](../src/content/world1-assembly.json), [docs/WORLD1_GATE_STUDIES_REVIVAL.md](../docs/WORLD1_GATE_STUDIES_REVIVAL.md), [scripts/audit-world1-gate-hosts.mjs](../scripts/audit-world1-gate-hosts.mjs), [docs/BALLZ2015_ACTOR_LEVEL_REVIVAL.md](../docs/BALLZ2015_ACTOR_LEVEL_REVIVAL.md), [src/content/ballz2015-actors.json](../src/content/ballz2015-actors.json), [public/assets/ports/archive-ballz-tracks-v2.json](../public/assets/ports/archive-ballz-tracks-v2.json), [src/content/ballz2015-early.json](../src/content/ballz2015-early.json), [docs/BALLZ2015_EARLY_REVIVAL.md](../docs/BALLZ2015_EARLY_REVIVAL.md), [src/archive-workbench.ts](../src/archive-workbench.ts), [src/ballz-descents.ts](../src/ballz-descents.ts), [src/archive-tracks-app.ts](../src/archive-tracks-app.ts), [public/assets/ports/archive-ballz-tracks-v3.json](../public/assets/ports/archive-ballz-tracks-v3.json).

Contrôles liés : [smoke-world1.mjs](../scripts/smoke-world1.mjs), [smoke-world1-studio.mjs](../scripts/smoke-world1-studio.mjs), [stockroom-recovery.test.mjs](../test/stockroom-recovery.test.mjs), [gate-world1-revival.test.mjs](../test/gate-world1-revival.test.mjs), [vendor-ballz2015-actors.mjs](../scripts/vendor-ballz2015-actors.mjs), [vendor-ballz2015-level1.mjs](../scripts/vendor-ballz2015-level1.mjs), [smoke-ballz-tracks.mjs](../scripts/smoke-ballz-tracks.mjs), [vendor-ballz2015-early.mjs](../scripts/vendor-ballz2015-early.mjs), [ballz-descents.test.mjs](../test/ballz-descents.test.mjs), [smoke-ballz-descents.mjs](../scripts/smoke-ballz-descents.mjs), [probe-archive-host.cs](../scripts/probe-archive-host.cs), [world1-suzanne-room.json](../scripts/fixtures/world1-suzanne-room.json).

<a id="archive-census-32"></a>
## 32. Map 1 (2011)

Source : 5. BallZ world and slide concepts, ligne 126 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les deux Map1.TVM concordent. La Cup propose une descente avec porte de mi-parcours, caméra et arrivée Web. La branche 999 utilise Level0.

- Accueil → Jeux / BallZ / Archive Cup — `archive-map1` ; [branchement](../src/main.ts).

À poursuivre : Retrouver un chargeur de Map1, ses matériaux et ses éventuels appels de score, caméra et arrivée hors du programme de 2011 inspecté.

Implémentation / données : [src/archive-map1-scene.ts](../src/archive-map1-scene.ts), [public/assets/ports/native-gameplay-v6.json](../public/assets/ports/native-gameplay-v6.json), [docs/NATIVE_GAMEPLAY_REVIVAL.md](../docs/NATIVE_GAMEPLAY_REVIVAL.md).

Contrôles liés : [smoke-map1.mjs](../scripts/smoke-map1.mjs), [vendor-ballz-2011.mjs](../scripts/vendor-ballz-2011.mjs), [native-gameplay-composition.test.mjs](../test/native-gameplay-composition.test.mjs).

<a id="archive-census-33"></a>
## 33. BallZ 2011 Level 0

Source : 5. BallZ world and slide concepts, ligne 127 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Level0 et SlideLarge ont les mêmes octets. Petits jeux active la branche 999 avec station physique, caméra de suivi et HUD de diagnostic, sans score ni victoire. Great Slide conserve sa course Web.

- Accueil → Jeux / BallZ / Archive Cup — `archive-great-slide` ; [branchement](../src/main.ts).
- Jeux ou Archives → Petits jeux → BallZ 2011 · Level 0 — [?app=native-games](https://graphysx.specialblend.ca/?app=native-games) ; [branchement](../src/main.ts).

À poursuivre : Retrouver un démarrage sur 999 et mesurer le suivi TV3D, le contact Newton et la commande sur manette. Le binaire conservé démarre sur 777.

Implémentation / données : [src/agent-world-starters.ts](../src/agent-world-starters.ts), [public/assets/ports/native-gameplay-v6.json](../public/assets/ports/native-gameplay-v6.json), [docs/NATIVE_GAMEPLAY_REVIVAL.md](../docs/NATIVE_GAMEPLAY_REVIVAL.md), [src/ballz-2011-scene.ts](../src/ballz-2011-scene.ts), [src/ballz-2011-axes.ts](../src/ballz-2011-axes.ts), [src/native-games-app.ts](../src/native-games-app.ts), [src/ballz-play.ts](../src/ballz-play.ts).

Contrôles liés : [smoke-great-slide.mjs](../scripts/smoke-great-slide.mjs), [vendor-ballz-2011.mjs](../scripts/vendor-ballz-2011.mjs), [native-gameplay-composition.test.mjs](../test/native-gameplay-composition.test.mjs), [smoke-ballz-2011.mjs](../scripts/smoke-ballz-2011.mjs), [smoke-native-gameplay-lifecycle.mjs](../scripts/smoke-native-gameplay-lifecycle.mjs).

<a id="archive-census-34"></a>
## 34. BallZ 2011 Level 1

Source : 5. BallZ world and slide concepts, ligne 128 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Level1 et SlideLong1 ont les mêmes octets. La Cup utilise les 828 sommets et 1 648 triangles à l’échelle 1:1 avec deux portes, suivi et arrivée Web.

- Accueil → Jeux / BallZ / Archive Cup — `archive-level1-2011` ; [branchement](../src/main.ts).

À poursuivre : Chercher un hôte de Level1 ou SlideLong1 avec matières et règles actives. Aucun branchement établi dans le programme de 2011.

Implémentation / données : [src/archive-level1-2011-scene.ts](../src/archive-level1-2011-scene.ts), [public/assets/ports/native-gameplay-v6.json](../public/assets/ports/native-gameplay-v6.json), [docs/NATIVE_GAMEPLAY_REVIVAL.md](../docs/NATIVE_GAMEPLAY_REVIVAL.md).

Contrôles liés : [smoke-level1-2011.mjs](../scripts/smoke-level1-2011.mjs), [vendor-ballz-2011.mjs](../scripts/vendor-ballz-2011.mjs), [native-gameplay-composition.test.mjs](../test/native-gameplay-composition.test.mjs).

<a id="archive-census-35"></a>
## 35. Slide 1

Source : 5. BallZ world and slide concepts, ligne 129 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** La révision Atmel 566/552, sa vraie balle, ses poses et 100 sphères jaunes de débogage partagent le repère source. Le suivi reprend le décalage de Area.cpp et le HUD affiche la vitesse. La révision StockRoom 282/556 reste comparée séparément. Les défis Web La flèche et Le puits reprennent respectivement la pente Atmel et la rampe StockRoom avec son ouverture.

- Archives → Pistes BallZ → Slide 1 — [?app=tracks](https://graphysx.specialblend.ca/?app=tracks) ; [branchement](../src/main.ts).

À poursuivre : Les commandes natives étaient incomplètes et les repères temporaires. Le lissage de caméra, le maillage des sphères et le temps accéléré sous Rapier sont adaptés. Aucun objectif natif supplémentaire confirmé.

Implémentation / données : [src/archive-ballz-tracks-scene.ts](../src/archive-ballz-tracks-scene.ts), [src/archive-tracks-app.ts](../src/archive-tracks-app.ts), [public/assets/ports/archive-ballz-tracks-v3.json](../public/assets/ports/archive-ballz-tracks-v3.json), [src/ballz-descents.ts](../src/ballz-descents.ts).

Contrôles liés : [ballz-tracks.test.mjs](../test/ballz-tracks.test.mjs), [vendor-atmel-track-assembly.mjs](../scripts/vendor-atmel-track-assembly.mjs), [smoke-ballz-tracks.mjs](../scripts/smoke-ballz-tracks.mjs), [smoke-ballz-tracks-lifecycle.mjs](../scripts/smoke-ballz-tracks-lifecycle.mjs), [ballz-descents.test.mjs](../test/ballz-descents.test.mjs), [smoke-ballz-descents.mjs](../scripts/smoke-ballz-descents.mjs).

<a id="archive-census-36"></a>
## 36. Slide 1A

Source : 5. BallZ world and slide concepts, ligne 130 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** La maquette 2271/2849 reprend son ancien constructeur, Ball.tvm à l’origine et les 100 sphères de débogage. Les deux dossiers Release confirment les octets de Slide1a.tvm et Ball.tvm. L’assemblage distinct ouvre dans le Studio. Les lacets proposent une descente Web dans les deux virages du bas.

- Archives → Pistes BallZ → Slide 1A → Assemblage d’époque — [?app=tracks](https://graphysx.specialblend.ca/?app=tracks) ; [branchement](../src/main.ts).

À poursuivre : L’ancien CLBall est un objet de rendu sans contrôleur physique actif. Les repères sont temporaires et les matériaux de présentation sont adaptés.

Implémentation / données : [src/archive-ballz-tracks-scene.ts](../src/archive-ballz-tracks-scene.ts), [src/archive-legacy-ballz-hosts.ts](../src/archive-legacy-ballz-hosts.ts), [src/content/legacy-ballz-hosts.json](../src/content/legacy-ballz-hosts.json), [src/ballz-descents.ts](../src/ballz-descents.ts), [src/archive-tracks-app.ts](../src/archive-tracks-app.ts), [public/assets/ports/archive-ballz-tracks-v3.json](../public/assets/ports/archive-ballz-tracks-v3.json).

Contrôles liés : [smoke-ballz-tracks.mjs](../scripts/smoke-ballz-tracks.mjs), [smoke-ballz-tracks-hosts.mjs](../scripts/smoke-ballz-tracks-hosts.mjs), [vendor-legacy-ballz-hosts.mjs](../scripts/vendor-legacy-ballz-hosts.mjs), [ballz-descents.test.mjs](../test/ballz-descents.test.mjs), [smoke-ballz-descents.mjs](../scripts/smoke-ballz-descents.mjs).

<a id="archive-census-37"></a>
## 37. Level.Slides

Source : 5. BallZ world and slide concepts, ligne 131 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Maquette sélectionnable : 792 sommets / 1524 triangles et groupes de matières. Défi Web « Les terrasses » avec descente sur le maillage, chrono et record.

- Archives → Pistes BallZ → level-slides — [?app=tracks](https://graphysx.specialblend.ca/?app=tracks) ; [branchement](../src/main.ts).

À poursuivre : Chargeur, pose native, caméra, spawn et objectif non établis.

Implémentation / données : [src/archive-ballz-tracks-scene.ts](../src/archive-ballz-tracks-scene.ts), [public/assets/ports/archive-ballz-tracks-v3.json](../public/assets/ports/archive-ballz-tracks-v3.json), [src/ballz-descents.ts](../src/ballz-descents.ts), [src/archive-tracks-app.ts](../src/archive-tracks-app.ts).

Contrôles liés : [smoke-ballz-tracks.mjs](../scripts/smoke-ballz-tracks.mjs), [smoke-ballz-tracks-lifecycle.mjs](../scripts/smoke-ballz-tracks-lifecycle.mjs), [ballz-descents.test.mjs](../test/ballz-descents.test.mjs), [smoke-ballz-descents.mjs](../scripts/smoke-ballz-descents.mjs).

<a id="archive-census-38"></a>
## 38. Level.Steps

Source : 5. BallZ world and slide concepts, ligne 132 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Maquette sélectionnable : 200 sommets / 120 triangles, les trois textures herbe, béton et bois sont retrouvées et liées. Défi Web « Les marches » avec virage sur dix volumes ajustés aux marches, chrono et record.

- Archives → Pistes BallZ → level-steps — [?app=tracks](https://graphysx.specialblend.ca/?app=tracks) ; [branchement](../src/main.ts).

À poursuivre : Chargeur, pose native, spawn, collisions et objectif non établis.

Implémentation / données : [src/archive-ballz-tracks-scene.ts](../src/archive-ballz-tracks-scene.ts), [public/assets/ports/archive-ballz-tracks-v3.json](../public/assets/ports/archive-ballz-tracks-v3.json), [src/ballz-descents.ts](../src/ballz-descents.ts), [src/archive-tracks-app.ts](../src/archive-tracks-app.ts).

Contrôles liés : [smoke-ballz-tracks.mjs](../scripts/smoke-ballz-tracks.mjs), [smoke-ballz-tracks-lifecycle.mjs](../scripts/smoke-ballz-tracks-lifecycle.mjs), [ballz-descents.test.mjs](../test/ballz-descents.test.mjs), [smoke-ballz-descents.mjs](../scripts/smoke-ballz-descents.mjs).

<a id="archive-census-39"></a>
## 39. Slide Bump

Source : 5. BallZ world and slide concepts, ligne 133 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Maquette sélectionnable : 699 sommets / 1456 triangles et topologie originale, matière nulle remplacée explicitement pour inspection. Défi Web « La combe » avec descente dans la combe, chrono et record.

- Archives → Pistes BallZ → slide-bump — [?app=tracks](https://graphysx.specialblend.ca/?app=tracks) ; [branchement](../src/main.ts).

À poursuivre : Chargeur, matériau/pose et règles non établis.

Implémentation / données : [src/archive-ballz-tracks-scene.ts](../src/archive-ballz-tracks-scene.ts), [public/assets/ports/archive-ballz-tracks-v3.json](../public/assets/ports/archive-ballz-tracks-v3.json), [src/ballz-descents.ts](../src/ballz-descents.ts), [src/archive-tracks-app.ts](../src/archive-tracks-app.ts).

Contrôles liés : [smoke-ballz-tracks.mjs](../scripts/smoke-ballz-tracks.mjs), [smoke-ballz-tracks-lifecycle.mjs](../scripts/smoke-ballz-tracks-lifecycle.mjs), [ballz-descents.test.mjs](../test/ballz-descents.test.mjs), [smoke-ballz-descents.mjs](../scripts/smoke-ballz-descents.mjs).

<a id="archive-census-40"></a>
## 40. Slide Bump GridTex

Source : 5. BallZ world and slide concepts, ligne 134 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Maquette sélectionnable : 685 sommets / 1456 triangles et EarthGri.bmp, réexport UV distinct, pas un doublon à supprimer. Défi Web « Le slalom » avec trois anneaux décalés sur le réexport UV, chrono et record.

- Archives → Pistes BallZ → slide-bump-gridtex — [?app=tracks](https://graphysx.specialblend.ca/?app=tracks) ; [branchement](../src/main.ts).

À poursuivre : Chargeur, pose et règles non établis.

Implémentation / données : [src/archive-ballz-tracks-scene.ts](../src/archive-ballz-tracks-scene.ts), [public/assets/ports/archive-ballz-tracks-v3.json](../public/assets/ports/archive-ballz-tracks-v3.json), [src/ballz-descents.ts](../src/ballz-descents.ts), [src/archive-tracks-app.ts](../src/archive-tracks-app.ts).

Contrôles liés : [smoke-ballz-tracks.mjs](../scripts/smoke-ballz-tracks.mjs), [smoke-ballz-tracks-lifecycle.mjs](../scripts/smoke-ballz-tracks-lifecycle.mjs), [ballz-descents.test.mjs](../test/ballz-descents.test.mjs), [smoke-ballz-descents.mjs](../scripts/smoke-ballz-descents.mjs).

<a id="archive-census-41"></a>
## 41. BallZ Track 1

Source : 5. BallZ world and slide concepts, ligne 135 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** L’assemblage RacinX contient la piste 385/447, BallShell et BallCtrl à (-20,310,225), la coque à 50 %, l’échelle interne 0,8, les 100 Ring.tvm à y=-397 et le ciel Clearblue. Les deux copies Release des modèles concordent. Le Studio conserve tous les objets. Le banc physique ouvre une deuxième composition en unités source avec les deux masses 50, les 101 enveloppes statiques, la gravité et l’amortissement des constructeurs. Le suivi de la coque reprend son décalage et son frustum C++. Studio conserve le banc et ses colliders. Le défi Web Le tunnel emprunte le tube intérieur sur les triangles du modèle, avec une bille et trois anneaux.

- Archives → Pistes BallZ → BallZ Track 1 → Assemblage d’époque / Banc physique ↗ Studio — [?app=tracks](https://graphysx.specialblend.ca/?app=tracks) ; [branchement](../src/main.ts).

À poursuivre : UpdateScene est vide et les commandes sont commentées. Rapier simule les enveloppes convexes dans le banc en unités natives. Le pas TV3D et la réponse du contact des deux corps concentriques restent à mesurer. SetRingPos écrit uniquement les meshes dans le C++; les colliders statiques du banc sont placés aux poses visuelles.

Implémentation / données : [src/archive-ballz-tracks-scene.ts](../src/archive-ballz-tracks-scene.ts), [src/archive-legacy-ballz-hosts.ts](../src/archive-legacy-ballz-hosts.ts), [src/content/legacy-ballz-hosts.json](../src/content/legacy-ballz-hosts.json), [src/archive-workbench.ts](../src/archive-workbench.ts), [src/archive-tracks-app.ts](../src/archive-tracks-app.ts), [src/ballz-descents.ts](../src/ballz-descents.ts), [public/assets/ports/archive-ballz-tracks-v3.json](../public/assets/ports/archive-ballz-tracks-v3.json).

Contrôles liés : [smoke-ballz-tracks.mjs](../scripts/smoke-ballz-tracks.mjs), [smoke-ballz-tracks-hosts.mjs](../scripts/smoke-ballz-tracks-hosts.mjs), [vendor-legacy-ballz-hosts.mjs](../scripts/vendor-legacy-ballz-hosts.mjs), [ballz-tracks.test.mjs](../test/ballz-tracks.test.mjs), [ballz-descents.test.mjs](../test/ballz-descents.test.mjs), [smoke-ballz-descents.mjs](../scripts/smoke-ballz-descents.mjs).

<a id="archive-census-42"></a>
## 42. MyWorld

Source : 6. Archived XML scene documents and sub-scenes, ligne 145 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les quatre enregistrements et leurs poses sont conservés dans un monde v2. La table XML rend l’avion détaillé et le cylindre ; le dispatch C++ conservé rend aussi les deux vrais Suzanne X avec chemins rétablis. Les deux lectures restent accessibles et voyagent dans le même document Studio. Le Studio exporte et relit les positions du XML avec annulation et rétablissement.

- Archives → Mondes XML → MyWorld → Ouvrir dans le Studio — [?app=xml-worlds&world=myworld](https://graphysx.specialblend.ca/?app=xml-worlds&world=myworld) ; [branchement](../src/main.ts).

À poursuivre : Établir la version exacte du chargeur associée au XML et le contexte physique d’origine. Suzanne garde sa conversion X compacte ; caméra, lumière et normales d’inspection sont adaptées.

Implémentation / données : [src/archive-xml-worlds-scene.ts](../src/archive-xml-worlds-scene.ts), [src/archive-xml-worlds-app.ts](../src/archive-xml-worlds-app.ts), [public/assets/ports/archive-xml-worlds-v2.json](../public/assets/ports/archive-xml-worlds-v2.json), [docs/XML_WORLDS_REVIVAL.md](../docs/XML_WORLDS_REVIVAL.md), [src/content/ballz-xml-worlds.json](../src/content/ballz-xml-worlds.json), [src/ballz-xml-worlds-environment.ts](../src/ballz-xml-worlds-environment.ts), [src/platform-editor.ts](../src/platform-editor.ts), [src/studio-simple.ts](../src/studio-simple.ts).

Contrôles liés : [archive-xml-worlds.test.mjs](../test/archive-xml-worlds.test.mjs), [smoke-xml-worlds.mjs](../scripts/smoke-xml-worlds.mjs), [smoke-xml-worlds-lifecycle.mjs](../scripts/smoke-xml-worlds-lifecycle.mjs).

<a id="archive-census-43"></a>
## 43. MyWorld — Copy

Source : 6. Archived XML scene documents and sub-scenes, ligne 146 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les sept enregistrements du document distinct sont conservés : quatre primitives, AirplaneLP et Level2 sont visibles avec leurs unités, pivots et matériaux sources. ArcheChinois reste une référence vide conservée dans le Studio. Le Studio exporte et relit les positions du XML avec annulation et rétablissement.

- Archives → Mondes XML → MyWorld Copy → Ouvrir dans le Studio — [?app=xml-worlds&world=myworld-copy](https://graphysx.specialblend.ca/?app=xml-worlds&world=myworld-copy) ; [branchement](../src/main.ts).

À poursuivre : ArcheChinois.TVM demeure sans correspondance dans les index et révisions inspectés. Le contexte physique natif reste à établir.

Implémentation / données : [src/archive-xml-worlds-scene.ts](../src/archive-xml-worlds-scene.ts), [src/archive-xml-worlds-app.ts](../src/archive-xml-worlds-app.ts), [public/assets/ports/archive-xml-worlds-v2.json](../public/assets/ports/archive-xml-worlds-v2.json), [docs/XML_WORLDS_REVIVAL.md](../docs/XML_WORLDS_REVIVAL.md), [src/content/xml-myworld-copy-scene.json](../src/content/xml-myworld-copy-scene.json), [src/xml-scene-environment.ts](../src/xml-scene-environment.ts), [src/platform-editor.ts](../src/platform-editor.ts), [src/studio-simple.ts](../src/studio-simple.ts).

Contrôles liés : [archive-xml-worlds.test.mjs](../test/archive-xml-worlds.test.mjs), [smoke-xml-worlds.mjs](../scripts/smoke-xml-worlds.mjs), [smoke-xml-worlds-lifecycle.mjs](../scripts/smoke-xml-worlds-lifecycle.mjs).

<a id="archive-census-44"></a>
## 44. TestWorld

Source : 6. Archived XML scene documents and sub-scenes, ligne 147 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les huit enregistrements sont conservés dans un monde v2. Quatre primitives et AirplaneLP sont visibles dans la vue source. Les deux entrées de type 13 gardent leur cible Bushx1. La vue facultative Buisson du Dominus utilise les trois poses dans le Studio. Le Studio exporte et relit les positions du XML avec annulation et rétablissement.

- Archives → Mondes XML → TestWorld → Ouvrir dans le Studio — [?app=xml-worlds&world=testworld](https://graphysx.specialblend.ca/?app=xml-worlds&world=testworld) ; [branchement](../src/main.ts).

À poursuivre : bush1.X manque à l’entrée Bushx1 et à ses deux copies. Les champs du XML source et le contexte physique encore indéterminé restent documentés.

Implémentation / données : [src/archive-xml-worlds-scene.ts](../src/archive-xml-worlds-scene.ts), [src/archive-xml-worlds-app.ts](../src/archive-xml-worlds-app.ts), [public/assets/ports/archive-xml-worlds-v2.json](../public/assets/ports/archive-xml-worlds-v2.json), [docs/XML_WORLDS_REVIVAL.md](../docs/XML_WORLDS_REVIVAL.md), [src/content/ballz-xml-worlds.json](../src/content/ballz-xml-worlds.json), [src/platform-editor.ts](../src/platform-editor.ts), [src/studio-simple.ts](../src/studio-simple.ts).

Contrôles liés : [archive-xml-worlds.test.mjs](../test/archive-xml-worlds.test.mjs), [smoke-xml-worlds.mjs](../scripts/smoke-xml-worlds.mjs), [smoke-xml-worlds-lifecycle.mjs](../scripts/smoke-xml-worlds-lifecycle.mjs).

<a id="archive-census-45"></a>
## 45. ObjectLibrary Catalog Grid

Source : 6. Archived XML scene documents and sub-scenes, ligne 148 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les 61 entrées originales passent dans le Studio, dont les 28 placements partagés avec le port. La lampe TVM retrouvée porte ses 1 875 sommets, 3 567 triangles et cinq matériaux. La vue Bibliothèque montre 49 objets sources. Avec variantes, MainBoard 3DS (16 135 sommets, deux textures), l’étude fountain 3DS, valve_handle.obj (572 triangles et trois cartes TGA converties sans perte) et sept placements végétaux Dominus portent à 59 les emplacements visibles. Les pivots, actions, matières, licences et chemins du XML demeurent conservés. Le Studio exporte et relit les positions du XML avec annulation et rétablissement. La visite cadre les pivots absents, indique leurs chemins et transmet les références au Studio. La duplication de Bushx1 et le seuil alpha des XMESH sont vérifiés sous TV3D. Duo propose trois jeux de mémoire avec 18 modèles Dominus de cette grille. Le mode solo conserve les records et le duel se joue à deux sur le même écran. Les cartes et les règles sont des créations Web.

- Archives → Dominus → Bibliothèque — [?app=dominus](https://graphysx.specialblend.ca/?app=dominus) ; [branchement](../src/main.ts).
- Duo → Dominus — [?app=duo](https://graphysx.specialblend.ca/?app=duo) ; [branchement](../src/main.ts).
- Jeux → Tous → Duo · Dominus — `archive-duo` ; [branchement](../src/main.ts).

À poursuivre : Dix fichiers exacts restent à retrouver pour douze emplacements. Bushx1_1 et Bushx1_2 sont deux copies de Bushx1. Dix ont une variante archivée identifiée. Les seuls pivots encore vides dans les deux vues sont ArcheChinois et SpaceControlTower. Retrouver les exports TVM/X exacts et une composition indépendante de la grille. Les douze entrées concernées sont valve_handle, Fontaine, ArcheChinois, SpaceControlTower, MainBoard, Bushx1, Bushx1_1, Bushx1_2, Bushx2, Bushx3, Bushx4 et green01.

Implémentation / données : [src/archive-dominus-scene.ts](../src/archive-dominus-scene.ts), [src/content/object-library-catalog.json](../src/content/object-library-catalog.json), [src/content/object-library-placements.json](../src/content/object-library-placements.json), [scripts/vendor-object-library.mjs](../scripts/vendor-object-library.mjs), [src/content/object-library-recovered.json](../src/content/object-library-recovered.json), [scripts/vendor-object-library-recovery.mjs](../scripts/vendor-object-library-recovery.mjs), [docs/REVIVAL_AND_UX.md](../docs/REVIVAL_AND_UX.md), [src/platform-editor.ts](../src/platform-editor.ts), [src/studio-simple.ts](../src/studio-simple.ts), [src/archive-revival-app.ts](../src/archive-revival-app.ts), [src/duo-scene.ts](../src/duo-scene.ts), [src/duo-app.ts](../src/duo-app.ts).

Contrôles liés : [smoke-revival-dominus.mjs](../scripts/smoke-revival-dominus.mjs), [archive-revivals.test.mjs](../test/archive-revivals.test.mjs), [vendor-object-library-recovery.mjs](../scripts/vendor-object-library-recovery.mjs), [object-library-bush.csv](../scripts/fixtures/object-library-bush.csv), [probe-archive-host.cs](../scripts/probe-archive-host.cs), [duo.test.mjs](../test/duo.test.mjs), [smoke-duo.mjs](../scripts/smoke-duo.mjs), [smoke-arcade-tour.mjs](../scripts/smoke-arcade-tour.mjs).

<a id="archive-census-46"></a>
## 46. Spline Flight Path

Source : 6. Archived XML scene documents and sub-scenes, ligne 149 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Le formulaire BallZ2015 lance le contrôleur sur Airplane.x. Les sept points du XML, les six segments jaunes et les positions du vol TV3D à 4 unités/s sont établis. La visite et la caméra de suivi s’ouvrent dans le Studio.

- Archives → Trajet spline → Studio — [?app=spline-flight](https://graphysx.specialblend.ca/?app=spline-flight) ; [branchement](../src/main.ts).

À poursuivre : Le port conserve une caméra Web et une horloge qui peut se positionner directement sur la spline. Le couplage Newton et l’exécution complète du formulaire natif restent sans équivalence.

Implémentation / données : [src/archive-prototypes-scene.ts](../src/archive-prototypes-scene.ts), [src/archive-prototypes-app.ts](../src/archive-prototypes-app.ts), [public/assets/ports/archive-prototypes-v2.json](../public/assets/ports/archive-prototypes-v2.json), [scripts/fixtures/prototypes/ballz2015-motion.json](../scripts/fixtures/prototypes/ballz2015-motion.json).

Contrôles liés : [archive-prototypes.test.mjs](../test/archive-prototypes.test.mjs), [smoke-archive-prototypes.mjs](../scripts/smoke-archive-prototypes.mjs), [smoke-archive-prototypes-lifecycle.mjs](../scripts/smoke-archive-prototypes-lifecycle.mjs).

<a id="archive-census-47"></a>
## 47. Anneaux / Ring Field

Source : 6. Archived XML scene documents and sub-scenes, ligne 150 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les trois tracés gardent 12, 3 et 60 positions. Le parcours Suzanne combine contacts sphériques, éclat et son de pièce et fiche des quatre temps. La glissière physique, la formation, le feu, les cubes d’essai et ShadedCube rejoignent les deux panneaux Zack, l’avion StockRoom et le texte 3D TV3D. Ils sont jouables ou cadrables dans Explorer la scène et sauvegardables dans le Studio. Le panneau du feu suit la caméra depuis son pied et joue les huit JPEG d’origine à 10 images/s. BigWay enregistre les poses des huit cubes, lit et écrit le XML et transmet les pistes au Studio. Le constructeur d’acteur de la sauvegarde lance Gate1.x une fois (250 clés à 24 i/s mesurées dans TV3D) et CubXScreensaver.tva à son échelle originale. Ces deux acteurs rejoignent Explorer la scène et le Studio. Une seconde composition, celle de Archive/bckup/3DScenes.cpp, reprend les deux cubes de référence, le Finish, les 31 cubes des grandes piles et AirplaneLP avec les six rangées de poses originales. Le premier banc retrouve le suivi de la bille et la fonction R de relevé : ajout de son point actuel, annulation, sauvegarde Studio et export du fichier Anneaux.xml avec le repère natif. Le banc permet maintenant de jouer en session libre. Chaque anneau rapporte un point. Le contact avec la plaque Finish compte un tour et replace la bille au départ avec le score acquis. Le premier banc retrouve TestKinematic, le trajet blanc de l’avion, le cycle ClearNight et SkyX de 43,2 secondes et le compteur Alpha. L’essai glissière cadre le plateau et déclenche le déplacement au contact.

- Accueil → Archives → Anneaux · les tracés de BallZ — [?app=ring-field](https://graphysx.specialblend.ca/?app=ring-field) ; [branchement](../src/main.ts).
- Accueil → Archives — `archive-ppl-lab` ; [branchement](../src/main.ts).
- Archives → BallZ2015 · le premier banc C++ → Studio — `archive-ballz2015-early` ; [branchement](../src/main.ts).

À poursuivre : Retrouver l’exécutable du XML V1_3, les trajets BigWay d’époque et une révision native exécutable de la glissière. La butée basse et la coupure à la porte haute sont mesurées sur banc. Le choc latéral et le trajet complet avec la bille gardent des écarts. Mesurer l’opacité de l’éclat et comparer le détourage du feu. TV3D a redémarré pour la mesure des acteurs. L’hôte de la table StockRoom à trois points reste indéterminé. Le premier constructeur lit Anneaux.xml. La révision suivante charge Suzanne1.obj. Les 60 points du brouillon ne touchent pas le plateau. La table exacte de la première version et une éventuelle piste d’époque restent à retrouver.

Implémentation / données : [src/archive-ring-field-app.ts](../src/archive-ring-field-app.ts), [src/content/ballz-ring-field.json](../src/content/ballz-ring-field.json), [server/ballz2015-pickup.json](../server/ballz2015-pickup.json), [server/ballz2015-course.json](../server/ballz2015-course.json), [src/ballz2015-course-app.ts](../src/ballz2015-course-app.ts), [server/ballz2015-host.json](../server/ballz2015-host.json), [src/content/ballz2015-stockroom.json](../src/content/ballz2015-stockroom.json), [src/ballz2015-host-scene.ts](../src/ballz2015-host-scene.ts), [src/archive-billboard-cycle.ts](../src/archive-billboard-cycle.ts), [src/ballz2015-host-explorer.ts](../src/ballz2015-host-explorer.ts), [src/ballz2015-slider.ts](../src/ballz2015-slider.ts), [src/ballz2015-bigway.ts](../src/ballz2015-bigway.ts), [src/ballz2015-bigway-panel.ts](../src/ballz2015-bigway-panel.ts), [src/archive-ppl-scene.ts](../src/archive-ppl-scene.ts), [src/archive-ppl-material.ts](../src/archive-ppl-material.ts), [docs/BALLZ2015_ACTOR_LEVEL_REVIVAL.md](../docs/BALLZ2015_ACTOR_LEVEL_REVIVAL.md), [src/content/ballz2015-actors.json](../src/content/ballz2015-actors.json), [src/scene3d-cubx-scene.ts](../src/scene3d-cubx-scene.ts), [src/ballz2015-early-scene.ts](../src/ballz2015-early-scene.ts), [src/content/ballz2015-early.json](../src/content/ballz2015-early.json), [docs/BALLZ2015_EARLY_REVIVAL.md](../docs/BALLZ2015_EARLY_REVIVAL.md), [src/archive-workbench.ts](../src/archive-workbench.ts).

Contrôles liés : [vendor-ballz-ring-field.mjs](../scripts/vendor-ballz-ring-field.mjs), [smoke-ballz-ring-field.mjs](../scripts/smoke-ballz-ring-field.mjs), [vendor-ballz2015-host.mjs](../scripts/vendor-ballz2015-host.mjs), [audit-ballz2015-slider.mjs](../scripts/audit-ballz2015-slider.mjs), [probe-ballz2015-slider-rapier.mjs](../scripts/probe-ballz2015-slider-rapier.mjs), [vendor-ballz2015-bigway.mjs](../scripts/vendor-ballz2015-bigway.mjs), [vendor-ballz2015-stockroom.mjs](../scripts/vendor-ballz2015-stockroom.mjs), [smoke-ballz2015-host.mjs](../scripts/smoke-ballz2015-host.mjs), [native-particles.test.mjs](../test/native-particles.test.mjs), [smoke-ppl.mjs](../scripts/smoke-ppl.mjs), [vendor-ballz2015-actors.mjs](../scripts/vendor-ballz2015-actors.mjs), [smoke-ballz2015-early.mjs](../scripts/smoke-ballz2015-early.mjs), [vendor-ballz2015-early.mjs](../scripts/vendor-ballz2015-early.mjs), [gate-world1-revival.test.mjs](../test/gate-world1-revival.test.mjs).

<a id="archive-census-48"></a>
## 48. Voie Lactée / Milky Way

Source : 6. Archived XML scene documents and sub-scenes, ligne 151 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Voie Lactée et le premier banc BallZ2015 conservent leurs cinq corps et leurs poses distinctes. L’atelier Scene3D et les deux Suzanne partagent aussi la couche nuageuse issue des 2 048 × 1 024 valeurs de luminance de EarthCloudsLowRes.png sous forme d'alpha. Au total, cinq compositions offrent les ouvertures transparentes sur la Terre. Les trois compositions Scene3D restent statiques. Fronde décline ces cartes et proportions dans cinq missions Web de tir orbital avec des champs de gravité éditables. La scène historique conserve ses poses et son orbite.

- Accueil → Archives — `archive-voie-lactee` ; [branchement](../src/archive-milkyway.ts).
- Archives → BallZ2015 · le premier banc C++ → Studio — `archive-ballz2015-early` ; [branchement](../src/main.ts).
- Fronde → Voie Lactée — [?app=fronde](https://graphysx.specialblend.ca/?app=fronde) ; [branchement](../src/main.ts).
- Jeux → Tous → Fronde · Voie Lactée — `archive-fronde` ; [branchement](../src/main.ts).

À poursuivre : EarthCloudsMapHigh.png reste à retrouver. Le mélange alpha Web approxime le mélange couleur TV3D de 2017. Matériaux, lumière et cadrage sont adaptés.

Implémentation / données : [src/archive-milkyway.ts](../src/archive-milkyway.ts), [src/ballz2015-early-scene.ts](../src/ballz2015-early-scene.ts), [scripts/fixtures/prototypes/archive-cloud-alpha.json](../scripts/fixtures/prototypes/archive-cloud-alpha.json), [src/content/ballz2015-early.json](../src/content/ballz2015-early.json), [docs/BALLZ2015_EARLY_REVIVAL.md](../docs/BALLZ2015_EARLY_REVIVAL.md), [src/scene3d-planets.ts](../src/scene3d-planets.ts), [docs/SCENE3D_EDITOR.md](../docs/SCENE3D_EDITOR.md), [src/orbital-shot-scene.ts](../src/orbital-shot-scene.ts), [src/orbital-shot-app.ts](../src/orbital-shot-app.ts), [docs/REVIVAL_AND_UX.md](../docs/REVIVAL_AND_UX.md).

Contrôles liés : [smoke-milkyway.mjs](../scripts/smoke-milkyway.mjs), [smoke-ballz2015-early.mjs](../scripts/smoke-ballz2015-early.mjs), [vendor-archive-cloud-alpha.py](../scripts/vendor-archive-cloud-alpha.py), [vendor-ballz2015-early.mjs](../scripts/vendor-ballz2015-early.mjs), [scene3d-editor.test.mjs](../test/scene3d-editor.test.mjs), [native-gameplay-composition.test.mjs](../test/native-gameplay-composition.test.mjs), [smoke-scene3d-editor.mjs](../scripts/smoke-scene3d-editor.mjs), [orbital-shot.test.mjs](../test/orbital-shot.test.mjs), [smoke-fronde.mjs](../scripts/smoke-fronde.mjs), [smoke-arcade-tour.mjs](../scripts/smoke-arcade-tour.mjs).

<a id="archive-census-49"></a>
## 49. Common Room

Source : 7. Standalone environments, vehicles, gameplay, and demos, ligne 164 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** La coque room.tvm et ses cartes DDS diffuse et normale sont accessibles. Le Studio ouvre aussi le dôme sky.tvm, ses six groupes et ses trois textures DDS. Le changement de vue est annulable. Les 250 triangles couvrent les quatre murs et le sol. La vue Salle + ciel montre le dôme à travers le plafond ouvert et sauvegarde les deux composants visibles. Décale réutilise la grille de 25 cases du sol dans dix casse-têtes Web éditables. La salle historique conserve ses vues séparées.

- Accueil → Archives — `archive-common-room` ; [branchement](../src/main.ts).
- Décale → Common Room — [?app=decale](https://graphysx.specialblend.ca/?app=decale) ; [branchement](../src/main.ts).
- Jeux → Tous → Décale · Common Room — `archive-decale` ; [branchement](../src/main.ts).

À poursuivre : La vue combinée centre le dôme agrandi dans la salle. L’assemblage, la caméra et l’éclairage sont des choix Web. L’hôte CommonRoom1/sky.tvm reste à retrouver.

Implémentation / données : [src/archive-worlds.ts](../src/archive-worlds.ts), [docs/BALLZ2015_ACTOR_LEVEL_REVIVAL.md](../docs/BALLZ2015_ACTOR_LEVEL_REVIVAL.md), [src/archive-workbench.ts](../src/archive-workbench.ts), [src/content/common-scenes.json](../src/content/common-scenes.json), [docs/REVIVAL_AND_UX.md](../docs/REVIVAL_AND_UX.md), [src/decale-scene.ts](../src/decale-scene.ts), [src/decale-puzzle.ts](../src/decale-puzzle.ts), [src/decale-app.ts](../src/decale-app.ts), [docs/REVIVAL_AND_UX.md](../docs/REVIVAL_AND_UX.md).

Contrôles liés : [smoke-archive-worlds.mjs](../scripts/smoke-archive-worlds.mjs), [audit-world1-gate-hosts.mjs](../scripts/audit-world1-gate-hosts.mjs), [probe-archive-host.cs](../scripts/probe-archive-host.cs), [world1-suzanne-room.json](../scripts/fixtures/world1-suzanne-room.json), [gate-world1-revival.test.mjs](../test/gate-world1-revival.test.mjs), [decale.test.mjs](../test/decale.test.mjs), [smoke-decale.mjs](../scripts/smoke-decale.mjs), [smoke-arcade-tour.mjs](../scripts/smoke-arcade-tour.mjs).

<a id="archive-census-50"></a>
## 50. Common Room 2 / Sky Space

Source : 7. Standalone environments, vehicles, gameplay, and demos, ligne 165 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** La salle et la théière d’origine reprennent leurs échelles, cartes et lumière. Le filtre Web à 25 échantillons suit le démonstrateur #23. Les deux effets et les six faces HDR du cube ont été exécutés dans TV3D 6.5, avec des captures de contrôle. Le dôme sky.tvm est accessible séparément dans Common Room.

- Accueil → Archives → Salle d’ombres Room2 — `archive-shadow-room2` ; [branchement](../src/main.ts).
- Accueil → Archives — `archive-meshlight-lab` ; [branchement](../src/main.ts).
- Accueil → Archives → Common Room → Ciel · sky.tvm — `archive-common-room` ; [branchement](../src/main.ts).

À poursuivre : Le stockage de profondeur WebGL et l’éclairage du matériau restent adaptés. Le composant sky.tvm garde sa provenance séparée.

Implémentation / données : [src/archive-meshlight-scene.ts](../src/archive-meshlight-scene.ts), [src/archive-meshlight-material.ts](../src/archive-meshlight-material.ts), [src/archive-shadow-room2-scene.ts](../src/archive-shadow-room2-scene.ts), [src/archive-worlds.ts](../src/archive-worlds.ts).

Contrôles liés : [smoke-meshlight.mjs](../scripts/smoke-meshlight.mjs), [smoke-archive-host-recovery.mjs](../scripts/smoke-archive-host-recovery.mjs), [smoke-archive-worlds.mjs](../scripts/smoke-archive-worlds.mjs).

<a id="archive-census-51"></a>
## 51. Dominus Environment / Port WIP

Source : 7. Standalone environments, vehicles, gameplay, and demos, ligne 166 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** Les 65 modèles Dominus et les 28 placements de catalogue sont éditables ; les deux X binaires sont décodés. La bibliothèque complémentaire retrouve Lamp.TVM et expose dix variantes de modèles archivés à leurs poses XML, dont MainBoard 3DS avec ses deux textures et la vanne Valve OBJ avec ses trois cartes. Courrier du port réunit neuf modèles de la galerie dans trois tournées jouables et éditables, avec escales ordonnées, épaves et navettes de nuit. La carte et les missions sont des créations Web.

- Accueil → Archives → Dominus — [?app=dominus](https://graphysx.specialblend.ca/?app=dominus) ; [branchement](../src/main.ts).
- Dominus → Courrier du port — [?app=harbor](https://graphysx.specialblend.ca/?app=harbor) ; [branchement](../src/main.ts).
- Jeux → Tous → Dominus · Courrier du port — `archive-harbor` ; [branchement](../src/main.ts).

À poursuivre : La source prouve un WIP d’environnement/éditeur, pas un village terminé. Galerie actuelle distincte de la composition.

Implémentation / données : [src/archive-dominus-scene.ts](../src/archive-dominus-scene.ts), [src/content/object-library-recovered.json](../src/content/object-library-recovered.json), [scripts/vendor-object-library-recovery.mjs](../scripts/vendor-object-library-recovery.mjs), [src/harbor-scene.ts](../src/harbor-scene.ts), [src/harbor-app.ts](../src/harbor-app.ts).

Contrôles liés : [smoke-revival-dominus.mjs](../scripts/smoke-revival-dominus.mjs), [smoke-revival-lifecycle.mjs](../scripts/smoke-revival-lifecycle.mjs), [archive-revivals.test.mjs](../test/archive-revivals.test.mjs), [smoke-harbor.mjs](../scripts/smoke-harbor.mjs), [harbor.test.mjs](../test/harbor.test.mjs), [smoke-arcade-tour.mjs](../scripts/smoke-arcade-tour.mjs).

<a id="archive-census-52"></a>
## 52. Piste Ovale / Impreza

Source : 7. Standalone environments, vehicles, gameplay, and demos, ligne 167 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** La Galerie présente la Piste Ovale TVM avec son groupe MGR4 vert à l’échelle 1:29. Les mondes CarScene d’Impreza sont accessibles dans leur visite dédiée. Le Garage propose le tour chronométré à mi-échelle sur les 236 triangles avec dix portiques et un record local. Le duel Web oppose deux Impreza physiques sur dix portes avec des passages indépendants et un départ décalé de trois secondes.

- Accueil → Archives — `archive-garage` ; [branchement](../src/main.ts).
- Archives → Impreza → Piste Ovale → Studio — [?app=impreza](https://graphysx.specialblend.ca/?app=impreza) ; [branchement](../src/main.ts).

À poursuivre : La course reprend un essai du prototype Web. Les deux CarScene utilisent leurs reliefs propres. La restitution de la physique native des voitures demeure ouverte.

Implémentation / données : [src/archive-vehicles-scene.ts](../src/archive-vehicles-scene.ts), [src/impreza-scene.ts](../src/impreza-scene.ts), [src/racinx-oval.ts](../src/racinx-oval.ts), [public/assets/vehicles/archive-piste-ovale-native.json](../public/assets/vehicles/archive-piste-ovale-native.json), [src/garage-duel.ts](../src/garage-duel.ts), [src/garage-driver.ts](../src/garage-driver.ts).

Contrôles liés : [smoke-impreza.mjs](../scripts/smoke-impreza.mjs), [smoke-archive-courses.mjs](../scripts/smoke-archive-courses.mjs), [smoke-vehicles.mjs](../scripts/smoke-vehicles.mjs), [vendor-piste-ovale.mjs](../scripts/vendor-piste-ovale.mjs), [smoke-garage-duel.mjs](../scripts/smoke-garage-duel.mjs), [motor-park.test.mjs](../test/motor-park.test.mjs).

<a id="archive-census-53"></a>
## 53. ZombieKiller

Source : 7. Standalone environments, vehicles, gameplay, and demos, ligne 168 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** ZombieKiller reprend la cage, les textures, les sphères Human et les 50 images de flammes natives à 15 i/s. La chasse et l’infection viennent de la première reprise web. Les acteurs et leurs flammes restent éditables et sauvegardables dans le Studio. Les nouvelles chasses reprennent le changement de direction au 21e appel de Human. Les cryptes, La percée et Le siège se jouent depuis la même entrée. Les deux défis dans Unity Arena et les records de sauvetage par chasse sont des créations Web.

- Archives → ZombieKiller — [?app=zombiekiller](https://graphysx.specialblend.ca/?app=zombiekiller) ; [branchement](../src/main.ts).
- Jeux → Tous → ZombieKiller — `archive-zombiekiller` ; [branchement](../src/main.ts).

À poursuivre : Poursuivre la fidélité Newton/TV3D. Les sources inspectées attestent des sphères Human et d’un squelette Zombie.cpp. Les modèles détaillés et l’arène native autonome restent sans source confirmée.

Implémentation / données : [src/zombiekiller-scene.ts](../src/zombiekiller-scene.ts), [src/zombiekiller-app.ts](../src/zombiekiller-app.ts), [src/agent-world-hunt.ts](../src/agent-world-hunt.ts), [src/agent-world-runtime.ts](../src/agent-world-runtime.ts), [public/assets/ports/archive-zombiekiller-v2.json](../public/assets/ports/archive-zombiekiller-v2.json), [docs/ZOMBIEKILLER_REVIVAL.md](../docs/ZOMBIEKILLER_REVIVAL.md).

Contrôles liés : [hunt.test.mjs](../test/hunt.test.mjs), [hunt-runtime.test.mjs](../test/hunt-runtime.test.mjs), [smoke-zombiekiller.mjs](../scripts/smoke-zombiekiller.mjs), [smoke-zombiekiller-lifecycle.mjs](../scripts/smoke-zombiekiller-lifecycle.mjs), [smoke-octagon-hunts.mjs](../scripts/smoke-octagon-hunts.mjs).

<a id="archive-census-54"></a>
## 54. HLSL Shadow Mapping #23

Source : 7. Standalone environments, vehicles, gameplay, and demos, ligne 169 du recensement. État daté : `PARTIAL`.

**Aujourd’hui : destination actuelle, avec limites explicites.** La salle et la théière d’origine reprennent leurs échelles, cartes et lumière. Le filtre Web à 25 échantillons suit le démonstrateur #23. Les deux effets et les six faces HDR du cube ont été exécutés dans TV3D 6.5, avec des captures de contrôle.

- Accueil → Archives → Salle d’ombres Room2 — `archive-shadow-room2` ; [branchement](../src/main.ts).
- Accueil → Archives — `archive-meshlight-lab` ; [branchement](../src/main.ts).

À poursuivre : Le stockage de profondeur WebGL et l’éclairage du matériau restent adaptés. Le composant sky.tvm garde sa provenance séparée.

Implémentation / données : [src/archive-meshlight-scene.ts](../src/archive-meshlight-scene.ts), [src/archive-meshlight-material.ts](../src/archive-meshlight-material.ts), [src/archive-shadow-room2-scene.ts](../src/archive-shadow-room2-scene.ts).

Contrôles liés : [smoke-meshlight.mjs](../scripts/smoke-meshlight.mjs), [smoke-archive-host-recovery.mjs](../scripts/smoke-archive-host-recovery.mjs).
