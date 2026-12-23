# Pistes BallZ · quatre défis Web

Dans **Archives → Pistes BallZ**, choisir **Découvrir les quatre descentes**, puis **Jouer**.
Chaque arrivée propose de rejouer ou de retrouver la galerie. Les trois premières permettent
aussi d’enchaîner. Les flèches pilotent la bille. Sur les marches, tourner à droite
après le deuxième anneau. Pour le slalom, viser successivement la gauche, la droite et la gauche.

## Ce qui vient des archives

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
72 unités sur le plus grand axe horizontal, avec l’ancre à la base du modèle,
la réflexion Z de l’import TVM puis une rotation Y. Les coordonnées de départ,
des trois anneaux et de la porte dans la table `routes` sont des choix Web.
Les terrasses gardent le cap de l’export, les deux combes tournent de 180°
et les marches de −90°. Le cap initial de la bille est −Z.

Rapier utilise les triangles importés pour les trois surfaces continues. Les marches
sont dix solides disjoints. La bille se coinçait dans la peau triangulée des blocs.
`treads()` prend le milieu de deux coins opposés et les trois axes des arêtes de
chaque groupe de vingt sommets. Les dix boîtes invisibles sont indépendantes du modèle
visuel dans le Studio. Si on déplace l’escalier, déplacer aussi ses collisions.

La bille du préfabriqué `ballz-ball-revival` utilise la gravité −22, un amortissement
linéaire de 0,55, une restitution de 0,08, un virage de 110°/s et une impulsion de saut de 8.
Le sol a un frottement de 0,55 et une restitution de 0,04. La caméra suit à [0, 11, 12],
champ de 59°. La collecte par proximité (2,4 unités) exige les trois anneaux avant la porte.
Une chute sous Y = −5 relance le départ. Les records locaux suivent les quatre identifiants
`descent-*` du document, sans seuil de médaille historique. Une copie Studio conservant
l’identifiant partage le record. Le bouton Studio en course restitue le départ et les anneaux.

## Contrôles

- `test/ballz-descents.test.mjs` valide les quatre scènes et les 200 sommets des dix solides.
- `scripts/smoke-ballz-descents.mjs` joue les quatre tracés au clavier, vérifie les temps,
  la reprise et les commandes tactiles, puis renomme le modèle, sauvegarde, ferme Chromium
  et termine la descente après réouverture à froid.
- Les contrôles `ballz-tracks`, `ballz-tracks-lifecycle` et `ballz-tracks-hosts`
  gardent la galerie, ses sauvegardes et les assemblages historiques sous test.
