# ZombieKiller — sources et chasse jouable

Entrées : **Jeux → Tous → ZombieKiller**, **Archives → ZombieKiller**, ou
`?app=zombiekiller`. La visite, le jeu et le Studio utilisent le même monde v2.
L’archive est lue uniquement ; cette livraison n’autorise aucune suppression.

## Trois chasses Web

**Les cryptes** garde la cour, les 14 humains, les dix infectés et les trois
secondes avant contagion de la première reprise. Ses identifiants restent
inchangés. Deux défis utilisent le décor de la fiche 24 dans des documents
distincts. La visite Unity Arena reste sans jeu.

- [La percée](https://graphysx.specialblend.ca/?app=zombiekiller&hunt=breach)
  place dix humains derrière deux abris. Deux groupes de trois infectés
  progressent sur les côtés. La contagion commence après huit secondes.
- [Le siège](https://graphysx.specialblend.ca/?app=zombiekiller&hunt=siege)
  place quatorze humains à six mètres du centre et douze infectés à quinze
  mètres. La bille part près du pilier. Le délai tombe à quatre secondes.

Le bouton **Chasses** ramène au choix du terrain et réinitialise la partie.
Le record du jeu privilégie le nombre de survivants puis le temps le plus
court. Il reste local au navigateur sous `graphysx.zombiekiller.v1.<chasse>`.
Le Studio conserve les règles et les acteurs. Son écran de test utilise
son propre chronométrage.

### Origine et placement du terrain

Dans `E:/Media/Datalake/bckup/Unity Projects/Arena/Assets`, les empreintes de
`Arena.unity`, `Models/Arena.obj`, `Models/Arena.mtl` et `Textures/arena.png`
correspondent à [la fiche Unity](../src/arena-archive-environment.ts).
Le même OBJ est présent sous `web-prototype/public/assets/arena-archive`
à la révision `f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`.
[La conversion](../scripts/vendor-archive-arena.mjs) conserve les 92 triangles
et l’atlas. Le modèle mesure 40 unités. Le chargeur centre les bornes Y
−1 et 1,046725. Une translation de 0,9147285 place le sol intérieur
(Y source −0,731366) à 0,16 comme dans la cour. Le sol, le pilier et les
parois utilisent le maillage triangulé. Huit limites invisibles prolongent
les parois au-dessus du rebord pour retenir la bille lors des sauts.

Les formations, les abris, les délais, la position des acteurs, ces limites
et le classement sont des choix Web dans [le constructeur](../src/zombiekiller-scene.ts).
Le prototype `race-scene.ts` pilote la poursuite et la contagion autour de
4182–4200, les impacts vers 5138 et la fin vers 9819–9822. Aucun lien
historique entre cette chasse et Arena.unity n’est établi.

Le contrôle `octagon-hunts` termine chaque chasse par la conduite et les
tirs. Il vérifie aussi le tactile, les records, la reprise et la victoire
depuis les deux scènes modifiées dans le Studio, sauvegardées, exportées,
rouvertes après redémarrage du navigateur puis réimportées.

## Ce qui vient des sources

Le [manifeste publié](../public/assets/ports/archive-zombiekiller-v2.json) et la
[fixture d’empreintes](../scripts/fixtures/zombiekiller-sources.json) identifient
12 fichiers de l’archive et quatre médias déjà décodés/publiés.
Les deux JSON de géométrie sont contrôlés après normalisation LF de Git ; les JPEG
sont contrôlés octet par octet. La publication vérifie séparément les octets Git servis.

- `GraphysX_1/ZombieKiller.cpp` et la variante 2016 : bille avec couple, cage extérieure,
  visée intérieure indépendante, saut permis après contact avec le sol.
- `Scene3D/GamePlayScreen.cpp` : `SuperCage.x`, `FireArrow800.jpg`, tir B avec
  `metal13.jpg`, rayon de projectile 0,15 et masse 1 ; dix sphères Human bleues.
- `Human.cpp` : marche aléatoire, changement de direction tous les 21 appels,
  angle aléatoire de ±40°, billboard de flamme optionnel.
- Le cycle de `Scene.cpp` et de `GraphysX/SceneEditor.cpp` charge les mêmes 50 PNG
  à 15 images/s. Le dossier exact `StockRoom/Flames/256x256/50 frames` est conservé
  dans le dépôt du Datalake. La v2 publie l’empreinte de chaque PNG et de ses pixels RGBA.
- `web-prototype/src/race-definitions.ts` et `race-scene.ts` : arène de 28 × 28,
  quatre murs, trois obstacles, 14 humains et 10 zombies, poursuite du plus proche,
  infection après trois secondes, squash, tirs et expiration.

**Correction de provenance :** `Zombie.cpp` est un squelette de 124 octets dans les deux
branches natives inspectées. Le C++ conservé utilise ZombieKiller comme contrôleur de
bille dans les courses ; un jeu natif de chasse autonome avec IA d’infection achevée
n’est pas établi. Les humanoïdes de la première reprise web étaient procéduraux.
La chasse actuelle reprend cette reconstruction web en utilisant les sphères natives ;
elle ne prétend pas retrouver des modèles Human/Zombie détaillés qui ne sont pas attestés.

### Du menu aux acteurs

Sur `f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`, Scene3D/App.cpp
enregistre les écrans. MainMenuScreen.cpp:77 et SelectRaceScreen.cpp:60
mènent à GameplayScreen::onEntry. GamePlayScreen.cpp:397–448 crée la
bille et dix Human. À partir de la ligne 184, la mise à jour rejoint
GraphysX_1/Scene.cpp:191–210 et sa boucle sur les entités.
Human.h initialise frameCount à zéro. Human.cpp:35–44 l’incrémente
vingt fois, tourne à l’appel suivant, puis repart de zéro. Le champ
historique `humanDirectionFrames` du manifeste v2 conserve la valeur
du seuil. Les nouvelles chasses utilisent 21/60 s par changement,
une conversion Web à 60 Hz. Les anciens intervalles enregistrés restent
prioritaires. Le B de GamePlayScreen.cpp:306–312 passe 1000 à shotBullet
pour la durée comptée en mises à jour. La chasse Web garde sa seconde
de durée de vie adaptée.

Dans l’autre dépôt (`e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d`),
ArduinoGUI/ArduinoGUI/ScreenSys/BallZScreen.cs et GfxNet/Zk.cpp relient le joueur au moteur.
GraphysX/ZombieKiller.cpp:114–120 garde le tir en commentaire.
La recherche de `*zombie*` dans les chemins de toutes les références Git
locales des deux dépôts retrouve les sources et des objets compilés.
La déclaration vZombies de Scene3D/GamePlayScreen.h ne suffit pas à
établir une création de zombies. Aucun lancement d’une chasse autonome
ni modèle détaillé associé n’a été identifié.

## Adaptations actuelles

La cage décodée conserve sa géométrie source. La bille/physique est agrandie pour lire
la scène ; la visée TVM BallFire utilise la texture native FireArrow800. Les sphères,
forces et limites de vitesse sont adaptées à Rapier. Les repères verts distinguent les
infectés, les repères chauds les humains. Un billboard suit chaque sphère et rejoue
les 50 images d’origine à 15 i/s. Sa base est ancrée sur la sphère et la flamme
dépasse le corps pour rester visible dans l’arène web.
Les flammes restent attachées aux acteurs quand la scène est sauvegardée dans le Studio.
Départs déterministes, lumière et caméra sont adaptés.

Le joueur élimine les infectés au contact ou avec B / **Tirer**. Les humains ne sont pas
des cibles. Le contact tient compte de la hauteur ; survoler un infecté ne l’élimine pas.
Les tirs sont physiques, bloqués par les obstacles et vérifiés par segments pour éviter
de sauter une cible entre deux pas. Hauteur/impulsion verticale sont adaptées aux sphères.
La durée d’un tir est la seconde de la reprise web ; **1000 dans le C++ signifie des appels
de mise à jour**, et 500 est une force initiale, pas une vitesse de 500 m/s.
Le chronomètre mesure le jeu ; le temps cible historique de 75 s n’est pas inventé en
limite d’échec. La victoire survient quand aucun infecté vivant ne reste.

## Studio, sauvegarde et reprise

**Ouvrir dans le Studio** fige les poses réelles des corps. Position des obstacles,
apparence, réglages de conduite et bloc `rules.hunt` restent des données éditables.
Les étiquettes `hunt-human`, `hunt-zombie` et `hunt-defeated` conservent les conversions
et éliminations. Les tirs sont temporaires et ne polluent pas les sauvegardes.
Transformer explicitement un tir en objet permanent le retire du nettoyage automatique,
y compris après la victoire. Les coordonnées de réinitialisation et les bornes restent
dans les limites finies de la plateforme (±10000).

Après **Enregistrer**, la scène se retrouve dans **Mes créations**, y compris après
redémarrage du navigateur. **Tester le jeu** ouvre ses commandes actuelles ; retour au
Studio sans changer de scène. **Repartir** restaure les rôles et départs déclarés par les
règles, rétablit les corps éliminés et garde les réglages de force/matière/obstacles.
Les références d’acteurs sont validées : supprimer un acteur encore requis par les règles
est refusé plutôt que de produire une sauvegarde impossible à recharger.

`rules.hunt` contient les acteurs/rôles/départs, bornes XZ, graine, cadence et angle de
marche, poussée humaine, délai/rayon d’infection, rayon de contact, étiquette/durée/rayon
des projectiles. Aucun comportement n’est détenu uniquement par l’écran de jeu :
`api.pause`, `api.step`, export/import et chargement hors de cet écran gardent les règles.
Pas de nouvelle boucle d’animation, de nouveau moteur ou d’élargissement du MCP.

## Contrôles reproductibles et limites

`node scripts/vendor-zombiekiller.mjs --check --audit-source` contrôle les empreintes
en lecture seule (`GRAPHYSX_ARCHIVE_ROOT` permet une autre racine).
`node --test test/hunt.test.mjs` vérifie contrats, poursuite, contacts et provenance.
`node --test test/hunt-runtime.test.mjs` vérifie la conservation des objets promus et
la protection des projections temporaires dans le vrai moteur sans affichage.
`scripts/smoke-zombiekiller.mjs` exerce le jeu physique, obstacles, conversion, victoire,
édition, sauvegarde et vrai redémarrage de navigateur, puis les écrans 320/390/844.
`scripts/smoke-zombiekiller-lifecycle.mjs` garde les frontières de chargement/Studio.
Les parcours WebGL passent sous le verrou machine ; une modification du runtime partagé
requiert le contrôle local complet, puis CI et réception de la révision publique exacte.
Les reçus de la chasse initiale sont dans `output/zombiekiller-revival/`. La provenance
des 50 images de flamme et les tests de leur réintégration sont consignés dans la
[PR #198](https://github.com/WindriderQc/GraphysX-Web/pull/198).
La comparaison image par image avec Newton/TV3D et la réception tactile sur appareil
physique restent à faire.
