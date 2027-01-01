# Pistes BallZ · neuf défis Web

Dans [Archives → Pistes BallZ](https://graphysx.specialblend.ca/?app=tracks&track=level-slides),
choisir une piste puis **Jouer**. Les flèches pilotent la bille. Ramasser les trois anneaux
puis franchir la porte turquoise, ou tomber dans le puits sur la septième piste.
**Descente suivante** permet de poursuivre la série. Chaque résultat propose aussi de
rejouer ou de retrouver la galerie.

## Les cinq nouveaux parcours du 1er janvier 2027

Les quatre premiers défis conservent leur départ et leur identifiant. Les cinq suivants
utilisent chacun le maillage de la galerie pour le rendu et les collisions Rapier.
Le tableau donne les coordonnées Web dans l’ordre X, Y, Z et les angles en degrés.

| Défi et export | Sommets / triangles | Début du SHA-256 | Rotation Y | Départ | Arrivée |
| --- | --- | --- | --- | --- | --- |
| [5 · La flèche](https://graphysx.specialblend.ca/?app=tracks&track=slide1-atmel-active) · Slide1.tvm | 566 / 552 | 3180052ac51e | 180 | 0, 41.6, 34 | 0, 4.6, −32 |
| [6 · Le tunnel](https://graphysx.specialblend.ca/?app=tracks&track=ballz-track1) · BallZTrack1.tvm | 385 / 447 | 6fabd80a7733 | 180 | 2.2, 49, 32 | 2.2, 5.5, −27 |
| [7 · Le puits](https://graphysx.specialblend.ca/?app=tracks&track=slide1-stockroom-revision) · Slide1.TVM | 282 / 556 | b1b5066ce91b | 0 | 13, 11.3, 32 | −17.9, −0.6, −23.6 |
| [8 · Les lacets](https://graphysx.specialblend.ca/?app=tracks&track=slide1a-legacy-active) · Slide1a.tvm | 2271 / 2849 | 2f64f07b76fd | 45 | −4.8, 18.5, 12 | 23, 3.4, −18.5 |
| [9 · Les passerelles](https://graphysx.specialblend.ca/?app=tracks&track=level1-ballz2015) · Level1.TVM | 460 / 276 | d7941517ba7b | 90 | −18, 29.4, 31 | 10, 5.6, −27 |

Les révisions C et E ci-dessous ont été vérifiées à nouveau. Le [manifeste de la galerie](../public/assets/ports/archive-ballz-tracks-v3.json)
et les [deux constructeurs](../src/content/legacy-ballz-hosts.json) donnent les chemins et
empreintes complets. Les fiches 31, 35, 36 et 41 gardent les limites des preuves natives.

- **La flèche** reprend la piste de `AtmelCubx/AtmelCubx/BallZ.cpp:9`.
  `Level.cpp:41–53` installe le niveau et ses repères. `Ball.cpp:14–20,118–124`
  place la balle à (−50, −4750, −250) et applique l’impulsion dans la branche RotBack.
  La vue source préserve ces poses. La course utilise une bille pilotable sur la pente à l’échelle 0,02.
- **Le tunnel** traverse l’intérieur de la piste de `Yanik C++ BCKUP/RacinX/3DScenes.h:157–171`.
  À la ligne 77, UpdateScene ne pilote aucune bille. `CLBallZ.cpp:3–10` place deux corps
  à (−20, 310, 225). Le banc physique garde ses enveloppes convexes. La descente utilise
  les triangles pour laisser le tube ouvert. La caméra à [0, 5.8, 5.5] et les trois lumières
  colorées sont des aides Web.
- **Le puits** utilise la révision compacte de `Archive/bckup/BallZ2015.bckup/Media/Slide1.TVM`.
  Tourner à gauche après la rampe. Une balise circulaire entoure le trou du modèle.
  Un déclencheur horizontal sous le plateau valide la chute.
- **Les lacets** reprennent `Yanik C++ BCKUP/BallZ.cpp:7–12` et `Level.cpp:41–53`.
  L’ancien constructeur affiche la balle à l’origine. Lors de l’essai Web à 90°,
  la bille lancée en (6.5, 25.4, 32) traverse la première section. Le départ jouable
  à 45° utilise donc la section inférieure. Deux virages à droite mènent à la sortie.
  La caméra à [0, 16, 5] passe au-dessus du rebord.
- **Les passerelles** utilisent le [Level1 de BallZ2015](BALLZ2015_ACTOR_LEVEL_REVIVAL.md#level1tvm-et-les-alias-des-niveaux).
  Viser la droite après le deuxième anneau. La caméra à [0, 14, 8] dégage le dernier virage.
  Le chargeur historique reste à retrouver.

## Les quatre premiers parcours du 23 décembre 2026

Sur les marches, tourner à droite après le deuxième anneau. Pour le slalom,
viser successivement la gauche, la droite et la gauche.

Les fiches 37 à 40 du [recensement](REVIVAL_CENSUS.md#archive-census-37) pointent
vers les quatre études. Le [manifeste v3](../public/assets/ports/archive-ballz-tracks-v3.json)
conserve pour chaque modèle le chemin, le SHA-256 complet, les groupes, les textures,
les dimensions et la normalisation. Les mêmes URL restent utilisées dans la galerie et en jeu.

| Export | Sommets / triangles | Début du SHA-256 | Descente |
| --- | --- | --- | --- |
| Level.Slides.TVM | 792 / 1524 | bfb6bad803 | Les terrasses |
| SlideBump.TVM | 699 / 1456 | d7d1534302 | La combe |
| Level.Steps.TVM | 200 / 120 | 2da7c1b3ca | Les marches |
| SlideBumpGridTex.TVM | 685 / 1456 | 894c5d07ac | Le slalom |

Relecture du 23 décembre 2026 sur GraphysX, copie C au commit
`f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25` et copie E au commit
`e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d`. Les fichiers Slides et Steps
de `E:/Media/Datalake/Tech/StockRoom` concordent avec les copies de StockRoom
du dépôt E et avec `Level4.TVM` et `Level.TVM` de
`Archive/bckup/BallZ2015.bckup/Media` du dépôt C. Ce dernier dossier contient aussi
les deux SlideBump. GridTex a ses propres UV et EarthGri.bmp. La combe garde la matière
de remplacement du visualiseur pour l’export sans matière.

Recherche insensible à la casse de Level.Slides, Level.Steps, SlideBump, Level.TVM et
Level4.TVM dans les CPP, H, CS et XML suivis des deux révisions. Aucun chargement
établi pour ces noms. Il reste à identifier l’hôte, les poses et les éventuelles règles.
Les marqueurs du Slide1 Atmel et les règles de l’Archive Cup restent propres à leurs hôtes.

## Choix de jeu

[buildDescent](../src/ballz-descents.ts) reprend l’échelle uniforme de la galerie,
72 unités sur le plus grand axe horizontal sauf pour la flèche, avec l’ancre à la base du modèle,
la réflexion Z de l’import TVM puis une rotation Y. Les coordonnées de départ,
des trois anneaux et de la porte dans la table `routes` sont des choix Web.
Les terrasses gardent le cap de l’export, les deux combes tournent de 180°
et les marches de −90°. Le cap initial de la bille est −Z.

Rapier utilise les triangles importés pour huit parcours. Les marches
sont dix solides disjoints. La bille se coinçait dans la peau triangulée des blocs.
`treads()` prend le milieu de deux coins opposés et les trois axes des arêtes de
chaque groupe de vingt sommets. Les dix boîtes invisibles sont indépendantes du modèle
visuel dans le Studio. Si on déplace l’escalier, déplacer aussi ses collisions.

La bille du préfabriqué `ballz-ball-revival` utilise la gravité −22, un amortissement
linéaire de 0,55, une restitution de 0,08, un virage de 110°/s et une impulsion de saut de 8.
Le sol a un frottement de 0,55 et une restitution de 0,04. Par défaut la caméra suit à [0, 11, 12],
champ de 59°. La collecte par proximité (2,4 unités) exige les trois anneaux avant la porte.
Une chute sous Y = −5 relance le départ. Les records locaux suivent les neuf identifiants
`descent-*` du document, sans seuil de médaille historique. Une copie Studio conservant
l’identifiant partage le record. Le bouton Studio en course restitue le départ et les anneaux.

## Contrôles

- `test/ballz-descents.test.mjs` valide les neuf scènes et les 200 sommets des dix solides.
- `scripts/smoke-ballz-descents.mjs` joue les neuf tracés au clavier, vérifie les temps,
  la reprise et les commandes tactiles, puis renomme le modèle, sauvegarde, ferme Chromium
  et termine les terrasses et le puits après réouverture à froid.
- Les contrôles `ballz-tracks`, `ballz-tracks-lifecycle` et `ballz-tracks-hosts`
  gardent la galerie, ses sauvegardes et les assemblages historiques sous test.
