# BallZ2015 · acteurs, atelier Suzanne et Level 1

## La porte qui était effectivement mise en mouvement

Dans la sauvegarde `GraphysX/Archive/bckup/BallZ2015.bckup`, la chaîne
`Realisateur.cpp` → `CLBallZScene` → `CLActorFactory::getInstance()` crée
deux acteurs. Le constructeur de `Actor.h` ligne 21 appelle
`CLActor("Gate", "c:\\Test\\Gate1.x", (0,0,0))`. Dans `Actor.cpp` lignes
25–44, le chargement X réussi active l'acteur, fixe l'échelle à 1, puis
appelle `PlayAnimation(0.005)` et `SetAnimationLoop(false)`.
`3DScenes.cpp` lignes 133 et 382 crée la fabrique et rend la scène.
Le média Gate1.x est conservé sous Media dans cette même sauvegarde.

Les quatre exports ont les mêmes 96 sommets locaux, 82 polygones et normales
de face. Leur maillage triangulé comporte 188 faces. Les matières et les
actions révèlent des révisions différentes.

| Export | Piste de position | Lecture sur le banc TV3D |
| --- | --- | --- |
| Gate1.x | GateBlock, 250 clés, Global | Vitesse 0,005, 24 clés/s, arrêt à la dernière pose |
| Suzanne1.DoorGate.x | Les mêmes 250 clés, GateBlockAction | Vitesse 1, 24 clés/s, arrêt à la dernière pose |
| BonedGate.x | Armature, 200 clés, Global | Vitesse 1, 24 clés/s, arrêt à la dernière pose sur le banc |
| BonedGateBody.x | Maillage et normales, sans piste | — |

Gate1 n'a pas de déclaration AnimTicksPerSecond. La cadence effective est
mesurée en appelant UpdateEx dans le DLL TV3D 6.5. Les deux autres X
déclarent 24 Hz. Sur les 87 poses relevées, l'erreur maximale entre les
translations décodées et les matrices TV3D est de 0,00000051 unité.
La durée de Gate1 est de 249/24 s, soit 10,375 s. Le média Web conserve
la matière bleue Material_001, les normales, les triangles et le repère
de la porte. DoorGate et BonedGate utilisent Material_002.

Dans [Archives → Anneaux → Explorer la scène](https://graphysx.specialblend.ca/?app=ring-field),
le cadrage **Gate1 · porte animée** donne accès à la lecture unique et à son
redémarrage. Cet acteur d'origine est un élément visuel sans corps Newton
attribué dans ce constructeur. Le cadrage **CubX · acteur animé** restaure
également CubXScreensaver.tva à (20, 5, 10) et à l'échelle 0,1 TV3D.
Les 69 nœuds et 44 maillages reprennent la piste TVA de 25 s déjà mesurée.
La scène, ses acteurs et les pistes s'ouvrent dans le Studio.

Le cycle de BonedGate dans Suzanne2 dispose désormais d'une mesure native
directe. Le [chargeur V1_3](WORLD1_GATE_STUDIES_REVIVAL.md#le-déclenchement-de-bonedgate)
conserve la porte fixe. Le déclenchement de cette variante dans la course reste un
choix du portage. La fabrique active retrouvée appartient à l'autre
révision, Gate1. Le lien résolu explicite rejoint ainsi l'étude Blender et
les modèles X, avec les appels historiques établis.

## L'atelier Suzanne V1_0

La sauvegarde Media/Suzanne1.xml contient huit enregistrements Object3D,
avec la table V1_0. SceneBuilder.h définit ce format et SceneBuilder.cpp
appelle les constructeurs PHYSICCUBE, PHYSICXMESH et PHYSICXSTATIC.
L'ancien enum ePHYSMAT commence avec WOOD à 0, FINISH à 1 et LEVEL à 2.
PhysicEntity.cpp utilise une enveloppe convexe pour le premier type X
physique et une collision d'arbre pour PHYSICXSTATIC.

[Mondes XML → Scènes StockRoom et BallZ2015](https://graphysx.specialblend.ca/?app=xml-worlds)
propose **Suzanne 1 · atelier V1_0**. Les sept modèles d'origine sont
Suzanne1.blend.x, Airplane.x, Piston, PistonStand, PistonTrigger, RotatorCube
et FinishLine. Le huitième objet est TestGravity, un cube dynamique
à (2, 6, 3). Les placements, masses, valeurs MeshControlled et matériaux
physiques sont repris dans le document. Les X reprennent la conversion
compacte déjà utilisée par les visites Suzanne, en conservant leurs
pivots. Le piston et le rotateur de masse nulle restent à leur pose XML.
Ils reprennent leur enveloppe convexe, et les quatre pièces PHYSICXSTATIC
utilisent leurs triangles. L'avion dense utilise le volume automatique Web.
L'animation du rotateur dans UpdateScene est commentée dans cette révision.
Le fichier XML original est téléchargeable octet pour octet. Les documents
du Studio conservent une version éditée séparément.

## Level1.TVM et les alias des niveaux

Le Level1.TVM de BallZ2015.bckup est identique à celui du dépôt StockRoom.
Il constitue une maquette distincte, avec 460 sommets, 276 triangles,
23 groupes MGRP et trois textures d'origine (metal13.jpg, concrete.png,
twoway.jpg). La nouvelle [visite Level 1 · BallZ2015](https://graphysx.specialblend.ca/?app=tracks&track=level1-ballz2015)
conserve ces éléments et leur échelle native sous une transformation
de présentation réversible. Elle partage le Studio avec les pistes existantes.
Le défi Web [Les passerelles](BALLZ_DESCENTS.md) suit les trois rampes de cette maquette. Son chargeur de jeu et ses règles d’époque restent sans correspondance établie.

La même comparaison établit les alias suivants.

| Fichier de la sauvegarde | Destination existante |
| --- | --- |
| Level.TVM | Level.Steps.TVM, octets identiques |
| Level4.TVM | Level.Slides.TVM, octets identiques |
| levelhole1.TVM et levelhole2.TVM | Level3.TVM, les 528 mêmes triangles, export sans matières du maître |
| Level2.TVM | Déjà visible dans MyWorld Copy |

Le registre conserve ces liens avec les 54 fiches historiques. Le Level1
de 2015 est une découverte supplémentaire, distincte du Level1 de 2011.

## Trajet World1 et autres hôtes recherchés

Deux autres contrôleurs sont établis dans les sources, avec des géométries
et des trajectoires propres.

- `BallZ 2011/Elevator.cpp` crée une sphère de rayon 5 et un trajet carré à
  Y=20, de côté 100, avec SetPathSpeed(20,true).
- `Archive/bckup/3DScenes.cpp` crée un cube ElevatorFloor de (10, 0,5, 10)
  à (0, −10, 9). La glissière suit (0, 2, 3), avec une coupure à Z=40.
  Ce mécanisme est déjà repris dans BallZ2015.

Le centre de World1Elevator1.TVM est environ (0,141, −13,692, 11,431).
Le centre de présentation au quai identifié dans le core est
(0,141, −6,658, 30,584). La pente Y/Z de cette liaison est de 0,3673,
contre 0,6667 pour la glissière du C++. Aucun appel actif découvert ne
charge le World1Elevator1.TVM dans ces contrôleurs. Les deux chargements
World1LevelHole de cette sauvegarde sont commentés. Le transport jouable
de World1 reste fondé sur ses pièces et le quai du maître, avec sa cadence
Web. Le trajet natif demeure indéterminé.

La recherche ciblée sous GraphysX, Codes, dump, Tech, StockRoom et bckup
a également examiné les listings de CubXScene.rar, AtmelCubx63_2003.rar,
du démonstrateur TV3D Ragdoll et de Unity Projects.zip (listing partiel,
erreur 7-Zip 2). Ces listings n'exposent aucun des noms World1, BonedGate,
Gate1 ou CommonRoom1 recherchés. La composition hôte de CommonRoom1
reste à retrouver. Les coques et Room2 demeurent accessibles.

## Reproduction

```powershell
node scripts/vendor-ballz2015-actors.mjs --check
node scripts/vendor-ballz2015-level1.mjs --check
node scripts/vendor-stockroom-scenes.mjs --check
node --test test/gate-world1-revival.test.mjs test/stockroom-recovery.test.mjs test/ballz-tracks.test.mjs
node scripts/verify.mjs --wait --checks=ballz2015-host,ballz2015-course,stockroom-scenes,blender-gates,ballz-tracks,ballz-tracks-lifecycle,world1,world1-studio,product-assets
```

La sonde `scripts/probe-archive-host.cs`, compilée en x86 à côté d'une
copie de TV3D65.dll et des trois X, accepte `gate-actor Gate1.x` (ou le
nom d'un des deux autres X). Les relevés sont conservés dans
[ballz2015-gate-actors-tv3d.json](../scripts/fixtures/prototypes/ballz2015-gate-actors-tv3d.json).
Le convertisseur vérifie les empreintes et les poses correspondantes.
Les originaux sont consultés en lecture seule.
