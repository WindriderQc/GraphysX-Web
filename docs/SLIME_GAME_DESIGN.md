# Slime et Marmottes — design du jeu

Document de design, pas de code. Il dit ce que devient le labo slime (`docs/SLIME_LAB.md`) quand
on en fait un vrai jeu : l'histoire, la structure d'une partie, le mode Learning, et l'ordre dans
lequel construire. Directions choisies par Yanik le 2027-01-01 (America/Toronto), après son essai
dans le casque (« le principe mécanique et visuel fonctionne »).

Ce qui ne change pas : Quest 3, WebXR, mains seules (les manettes restent un repli), joueur
immobile, parties courtes, nuit phosphorescente, visuel d'abord. Les deux gestes restent, lancer à
main nue et lance-pierre. Jeu original.

## Décisions

| Sujet | Choix | Ensuite |
| --- | --- | --- |
| Titre | **Slime et Marmottes** (titre de série) | Chaque saison garde son nom |
| Univers | **La Veillée** | Le Potager de minuit, puis La Fête des Lueurs |
| Structure | **La veillée en trois temps**, sur une colline qui garde ce qu'on a allumé | — |
| Learning | **La couleur est la réponse** | La bonne marmotte, puis le labo du lance-pierre |
| Apprenants | 5 à 7 ans et 8 à 10 ans | — |
| Matières | Maths, puis sciences, anglais, français | — |

## L'histoire

La colline s'est éteinte. Tu en es le Veilleur : tu restes à ton établi, devant tes pots de slime,
qui est de la lumière liquide. Les marmottes le savent et sortent en réclamer. Une marmotte touchée
prend la couleur, titube de joie et redescend la porter dans ses galeries : des champignons
s'allument autour de son terrier, de la couleur qu'elle a reçue. Lancer de la slime est un cadeau,
jamais une punition.

La marmotte dorée est **la Doyenne**. Elle sort peu, reste peu, et sa lumière vaut plus.

Trois saisons de la même colline, une seule histoire :

1. **La Veillée** : rallumer. La colline passe du noir à la lueur, zone par zone.
2. **Le Potager de minuit** : protéger. La lumière a fait pousser un potager phosphorescent, et
   des marmottes chapardeuses viennent le croquer. Ton comique, nouvelles marmottes (casque à deux
   coups, parapluie, cheffe de bande), et on peut perdre une partie du jardin.
3. **La Fête des Lueurs** : fêter. Tout le monde fait la paix ; chaque marmotte réclame sa
   couleur pour le défilé, et la nuit finit par la parade de celles qu'on a habillées.

Ce qui change d'une manche à l'autre dans la Veillée : la colline elle-même. Ce qu'on allume
reste allumé, pendant la nuit et d'une nuit à l'autre. **Le paysage est le score.**

## La clairière : on choisit en lançant

Aucun menu, aucun rayon à pointer. Tout ce qui se choisit est une cible qui reçoit de la slime,
comme le gong aujourd'hui. Ces cibles rentrent dans la colline pendant une manche, comme les
disques.

| Cible | Où | Ce qu'elle fait |
| --- | --- | --- |
| Gong doré | À droite, bas et proche (place actuelle) | Commence la prochaine nuit, ou la manche suivante |
| Lanterne du savoir | À gauche, en miroir du gong | Ouvre le mode Learning |
| Ardoise | Au centre (la dalle actuelle) | Porte le titre, la consigne, le bilan. Reste la toile à peindre hors manche |
| Sept pierres de lune | Au pied de l'ardoise | Montrent les sept nuits de la saison et leurs lunes ; lancer dessus rejoue cette nuit |
| Trois lanternes | Sur la crête | Les trois saisons. Une seule allumée au début |

En arrivant, rien n'est demandé : on est déjà en train de jouer avec la slime, comme dans le labo.
Le bandeau dit le titre et « Lance sur le gong pour veiller ». Aucun réglage n'est montré dans le
casque ; durée, aide à la visée et qualité d'image restent des paramètres d'adresse.

## Une veillée en trois temps

Une partie est une nuit, environ cinq minutes. Trois manches courtes, la colline s'ouvre en
montant :

| Manche | Terriers ouverts | Marmottes dehors | Lumière |
| --- | --- | --- | --- |
| 1. Le pied | Les trois proches (10 lueurs) | Une, puis deux ; elles restent longtemps | Le bas de la colline |
| 2. Le flanc | Cinq : proches et côtés (20 lueurs) | Jusqu'à deux ou trois | Le milieu |
| 3. La crête | Les sept (30 lueurs au fond) | Jusqu'à trois ; la Doyenne plus souvent | Le haut, puis l'aube |

- **Durée** : 45 s par manche pour commencer (à régler dans le casque ; le labo joue 60 s).
- **Entre deux manches** : le gong ressort, les galeries allumées pulsent, on souffle. La manche
  suivante commence quand le joueur frappe le gong. Sans lancer pendant une minute, la nuit se
  termine doucement et garde ce qui a été allumé.
- **Horloge** : la lune traverse le ciel pendant la manche ; le bandeau garde les chiffres.
- **Suivi perdu** : si les deux mains disparaissent plus de trois secondes, le temps s'arrête.
- **Fin** : l'aube. Le ciel se réchauffe, tout ce qui est allumé pulse, les marmottes sortent
  saluer, le bandeau donne le bilan. Le gong ressort : « Encore une nuit ? »

### Score, récompenses, difficulté

- **Lueurs** : les points actuels (10, 20, 30, Doyenne 50), additionnés sur les trois manches.
  Record par nuit, gardé sur l'appareil.
- **Lunes** : une à trois par nuit, selon la part de marmottes touchées sur celles qui sont
  sorties (croissant à 40 %, demi-lune à 60 %, pleine lune à 80 % ; seuils à régler). Une part
  plutôt qu'un total, pour qu'une nuit lente vaille autant qu'une nuit rapide.
- **Série** : cinq touches de suite sans évasion font venir un essaim de lucioles, qui allume un
  champignon de plus. Rien n'est jamais retiré.
- **Ce qu'on gagne** : la lumière qui reste, une troisième couleur (cyan) après la première nuit,
  les nuits suivantes, puis les saisons.
- **Sept nuits par saison**, chacune avec une particularité (liste à confirmer en route) :
  première nuit (la première marmotte attend d'être touchée, c'est le tutoriel), jumelles, brume
  sur le fond, vent qui pousse la slime, timides, couleur réclamée, nuit de la Doyenne.
- **Petits joueurs** : pas de choix de difficulté. Si la première manche se passe mal (moins
  d'un tiers de marmottes touchées), le reste de la nuit est adouci : séjours plus longs, aide à
  la visée forte.

## Mode Learning : la couleur est la réponse

Chaque pot prend un sens, écrit sur une pancarte au-dessus de lui et rappelé sur l'ardoise :
« Vert : pair · Rose : impair ». Les marmottons sortent avec une pancarte (un nombre, un mot, une
image) et on leur lance la bonne couleur. La réponse se donne en trempant la main : rien à lire
en vol, le rythme du lancer reste intact.

Dans l'histoire, c'est **la classe de nuit** : la Doyenne fait l'école, et chaque bonne réponse
allume une étoile.

- **Entrer** : un lancer sur la lanterne du savoir. Quatre lanternes sortent, une par matière,
  avec un pictogramme ; on en touche une. La première fois seulement, deux champignons (un petit,
  un grand) demandent le niveau : 5 à 7 ans ou 8 à 10 ans. Il est gardé sur l'appareil, puis
  s'ajuste aux réponses.
- **Une leçon** : une seule règle, douze pancartes. Pas de chrono. Le marmotton attend (environ
  6 s pour les petits, 4 s pour les grands), un à la fois, puis deux.
- **Juste** : il s'illumine, danse, et sa pancarte s'affiche en grand sur l'ardoise.
- **Faux** : la slime glisse, il fait non de la tête et attend un second essai. Au deuxième faux,
  le bon pot pulse. Aucun point n'est retiré, rien n'est dit de négatif.
- **Lance-pierre** : la poche prend la couleur du dernier pot touché (à régler dans le casque).
- **Lisibilité** : seuls les terriers proches et de côté servent (2,6 m à 4,9 m), pancartes
  grandes.
- **Progrès** : chaque règle a sa constellation. Une pancarte réussie du premier coup deux fois
  de suite allume une étoile ; une pancarte ratée revient plus tôt. Le ciel montre ce qu'on sait,
  la colline montre ce qu'on a joué.

### Premières règles

| Matière | 5 à 7 ans | 8 à 10 ans |
| --- | --- | --- |
| Maths | Plus petit ou plus grand que 5 (points, puis chiffres) ; addition vraie ou fausse jusqu'à 10 | Pair ou impair jusqu'à 100 ; « 6 × 7 = 42 » vrai ou faux ; multiple de 3 ou non ; plus petit ou plus grand que ½ |
| Sciences | Vivant ou non vivant ; flotte ou coule | Mammifère ou oiseau ; solide ou liquide ; attiré par l'aimant ou non |
| Anglais | L'image et le mot vont ensemble, oui ou non | Animal ou nourriture ; le mot anglais et sa traduction vont ensemble, oui ou non |
| Français | Le ou la | Nom ou verbe ; masculin ou féminin |

Les maths sont fabriquées par le code. Les autres matières viennent de petites listes (une
quarantaine d'entrées par règle : ce qui s'affiche, la bonne couleur, le niveau). Les images sont
des émojis dessinés sur la pancarte, sans fichier d'image à fournir.

### Formats suivants

1. **La bonne marmotte** : la question est sur l'ardoise, trois marmottons portent chacun une
   réponse, on vise le bon. Pour ce qu'il faut retrouver et non trier : tables, vocabulaire.
2. **Le labo du lance-pierre** : la mécanique est la leçon. Angle et force affichés, distances
   marquées sur la colline, deux couleurs qui se mélangent sur une même marmotte, « donne trois
   boules » pour compter.
3. **Troisième pot** (cyan) pour les règles à trois familles : solide, liquide, gaz.

## Plan de construction

Chaque étape se termine par quelque chose qu'on joue dans le casque. Le code est dans
`src/slime-lab/`. La branche `codex/slime-feel` est fusionnée (PR 370). Les étapes 1 (PR 374) et
2 (PR 387) sont faites et jouées dans le labo. L'étape 3 est construite : le jeu a sa page,
`/slime-et-marmottes.html`, décrite dans [SLIME_GAME.md](SLIME_GAME.md) avec ses choix à
confirmer. L'étape 4 est construite, pas encore jouée dans le casque : sur cette page, la lanterne
du savoir ouvre la classe de la nuit, en maths et sur deux niveaux (même note, « The night
class », avec ses choix à confirmer). L'étape 5 est construite, pas encore jouée dans le casque :
la lanterne du savoir fait sortir quatre lanternes, les leçons de sciences, d'anglais et de
français se jouent par listes avec des pancartes de mots et d'images, les réussites allument des
étoiles gardées sur l'appareil et dessinées en constellations, et la page hors casque a un mot
pour le parent (même note, « The four subjects », avec ses choix à confirmer). Le contenu des
listes reste à relire par Yanik dans [SLIME_LISTS_REVIEW.md](SLIME_LISTS_REVIEW.md), avec trois
points ouverts. L'étape 6 est construite, pas encore jouée dans le casque : chacune des sept nuits
a sa particularité (jumelles, brume, vent, timides, couleurs, nuit de la Doyenne), la première
nuit jouée jusqu'à l'aube fait pousser un troisième pot, cyan, et l'ardoise comme les pierres de
lune annoncent la nuit qui vient (même note, « The seven nights », avec ses choix à confirmer).
`?nuit=2` à `?nuit=7` jouent une nuit à l'essai sans rien garder sur l'appareil. La règle des
« petits joueurs » ci-dessus n'existe pas dans le code, et l'étape 6 ne l'a pas construite. Les
règles restent dans des fichiers purs et testés, comme `round.ts`.

| Étape | Ce qu'on joue à la fin | Ce que ça touche |
| --- | --- | --- |
| 1. La nuit en trois temps | Trois manches enchaînées (pied, flanc, crête), pause au gong, bilan en lueurs et en lunes, record par nuit. Aucun nouveau dessin | `round.ts` (terriers ouverts et réglages par manche), un nouveau `night.ts` pur, bandeau, tests Node, une nuit rejouée dans le smoke |
| 2. La colline se rallume | Champignons et galeries qui s'allument à chaque touche et restent, d'une nuit à l'autre. Lune-horloge, aube | Décor, stockage sur l'appareil, captures à regarder |
| 3. L'accueil sans menu | Titre, gong pour la prochaine nuit, sept pierres de lune, première nuit-tutoriel. Le jeu prend sa propre page ; le labo reste l'établi de réglage | Nouvelle page qui réutilise les modules du labo |
| 4. Learning, maths | Lanterne du savoir, pancartes, règle sur l'ardoise, erreurs sans pénalité, deux niveaux. Règles de maths seulement | Un nouveau `lesson.ts` pur, pancartes (`placard.ts`), décor et façade de la classe (`classroom.ts`, `school.ts`), tests Node, smoke `slime-lesson` |
| 5. Learning, les trois autres matières | Sciences, anglais, français par listes. Constellations. Récapitulatif pour le parent sur la page hors casque | Listes de contenu (`lists.ts`), étoiles et ciel (`constellations.ts`, `starsky.ts`), mot du parent (`recap.ts`), quatre lanternes et pancartes de mots et d'images, un carnet par matière, tests Node, smoke `slime-subjects` |
| 6. Les sept nuits de la Veillée | Une particularité par nuit, la nuit de la Doyenne, la troisième couleur | Un nouveau `traits.ts` pur (réglages par nuit, brume, vent, nuit d'essai), réglages de manche en plus dans `round.ts`, brume et vent dessinés (`weather.ts`), emblèmes des nuits (`emblems.ts`), troisième pot, tests Node, smoke `slime-nights` |
| 7. Le Potager de minuit | Deuxième saison jouable | Nouvelles règles de manche, nouvelles marmottes |
| 8. La Fête des Lueurs | Troisième saison jouable, parade | Couleur réclamée, mélanges |
| 9. Learning, formats suivants | La bonne marmotte, puis le labo du lance-pierre | Nouveaux types de leçon |

Validation à chaque étape : tests Node pour les règles, smokes `slime-lab`, `slime-game`,
`slime-lesson`, `slime-subjects` et `slime-nights` ciblés pour les parcours du labo, du jeu, de la classe, des quatre matières et des sept nuits, captures inspectées pour tout ce qui se voit, un seul gate à
la fois sur la machine. Le rythme, la lisibilité et le ressenti ne se vérifient que dans le casque.

## Ce qui reste ouvert

À trancher par Yanik :

- **Adresse** : garder `graphysx.specialblend.ca` ou ouvrir une adresse à part, du genre
  `3d.specialblend.ca` (évoquée, pas décidée).
- **Un ou plusieurs joueurs par appareil** : la colline et le ciel sont gardés par appareil. Une
  colline de famille, ou une par enfant ? Dans le second cas il faut choisir qui joue, sans menu.

À vérifier dans le casque :

- 45 s par manche et trois manches d'affilée : fatigue des bras, envie de continuer.
- Pancartes lisibles à 4,9 m, et temps de réflexion des 5 à 7 ans.
- Émojis en couleur dans une texture sur le navigateur du Quest.
- Voix : pour les petits qui ne lisent pas, dire la pancarte à voix haute serait mieux que
  l'écrire. À essayer avec la synthèse vocale du navigateur ; sinon, sons enregistrés.
- Fréquence d'image avec une colline entièrement allumée.
- Les sept nuits : si un enfant de 5 ans comprend chaque particularité sans lire ; si deux mains
  suivent les jumelles ; si la brume cache trop ou pas assez ; si on vise dans le vent ou si on
  attend l'accalmie ; si le coup d'œil des timides se voit du banc ; si la goutte de couleur se lit
  sur les terriers du fond ; si les trois adieux de la Doyenne font une fin ; si le troisième pot
  est à portée sans gêner le lance-pierre (`?pot3=`).

## Hors périmètre

Pas de déplacement, pas de menu pointé, pas de compte ni de classement en ligne, pas de
multijoueur.
