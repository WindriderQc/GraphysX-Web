# Slime et Marmottes — planche de relecture des listes

> Fichier produit par `node scripts/slime-lists-review.mjs` depuis `src/slime-lab/lists.ts`.
> Ne pas le corriger à la main : corriger la liste, relancer le script. Un test échoue si les deux divergent.

Les 11 règles du mode Learning qui viennent de listes (sciences, anglais, français), soit 440 pancartes. Les maths sont fabriquées par le code et ne sont pas ici.

**À relire par Yanik.** Chaque pancarte doit être juste, sans discussion possible, et à la portée de l'âge. Les tests vérifient la forme (nombre, équilibre, doublons, longueur, émojis, mots interdits) ; ils ne savent pas si un canard flotte.

Comment lire :

- **Vert** est le pot lime, à gauche ; **Rose** est le pot magenta, à droite. La colonne dit la couleur qui est la bonne réponse.
- Une barre « / » montre où un mot de plus de 10 lettres est coupé en deux lignes sur la pancarte.
- Dans les règles « vont ensemble, oui ou non », la troisième colonne dit ce qui aurait été juste.
- La clé entre accents graves est le nom de la règle dans le code.

## Trois points laissés à Yanik

Pas encore tranchés. Les listes sont jouables telles quelles ; chacun est repris sous sa règle.

1. **Flotte ou coule ?** Rien n'a été mis dans une bassine : la règle repose sur ce qu'on sait. À essayer avant de valider : aubergine, concombre, arachide dans sa coque, laitue, poivron et champignon côté flotte ; patate et raisins côté coule.
2. **Attiré par l'aimant ?** le mot « agrafe » plutôt que « broche », qu'on dit plus souvent ici ; et aucun métal côté non, donc la règle ne dit pas encore qu'un métal peut ne pas être attiré.
3. **Masculin ou féminin ?** Trois masculins à voyelle initiale restent (oiseau, éléphant, océan), pour que la première lettre ne donne pas la réponse ; ceux qui changent de genre dans la langue de tous les jours sont écartés.

## Sommaire

| Matière | Règle | Âge | Sur la pancarte | Vert | Rose | Pancartes |
| --- | --- | --- | --- | --- | --- | --- |
| Sciences | Vivant ou non vivant ? | 5 à 7 ans | une image et son mot | vivant | non vivant | 20 + 20 |
| Sciences | Flotte ou coule ? | 5 à 7 ans | une image et son mot | flotte | coule | 20 + 20 |
| Sciences | Mammifère ou oiseau ? | 8 à 10 ans | un mot seul | mammifère | oiseau | 20 + 20 |
| Sciences | Solide ou liquide ? | 8 à 10 ans | un mot seul | solide | liquide | 20 + 20 |
| Sciences | Attiré par l'aimant ? | 8 à 10 ans | un mot seul | oui | non | 20 + 20 |
| Anglais | Le mot va avec l'image ? | 5 à 7 ans | une image et son mot | oui | non | 20 + 20 |
| Anglais | Animal ou nourriture ? | 8 à 10 ans | un mot seul | animal | nourriture | 20 + 20 |
| Anglais | Le mot et sa traduction vont ensemble ? | 8 à 10 ans | deux mots, l'un sous l'autre | oui | non | 20 + 20 |
| Français | Le ou la ? | 5 à 7 ans | une image et son mot | le | la | 20 + 20 |
| Français | Nom ou verbe ? | 8 à 10 ans | un mot seul | nom | verbe | 20 + 20 |
| Français | Masculin ou féminin ? | 8 à 10 ans | un mot seul | masculin | féminin | 20 + 20 |

## Sciences

### Vivant ou non vivant ? — 5 à 7 ans

Clé `vivant` · une image et son mot · 20 + 20 pancartes

Écarté exprès : ce qui a été vivant et qu'on a cueilli, coupé ou pondu (fruit, bûche, œuf, graine, champignon de l'épicerie, fleur coupée, sapin de Noël) ; ce qui bouge sans vivre (feu, nuage, rivière, soleil à visage) ; les jouets en forme d'animal. À regarder : le bébé côté vivant, le robot côté non vivant.

| Vert : vivant | Rose : non vivant |
| --- | --- |
| 🐱 chat | ⚽ ballon |
| 🐶 chien | 🚗 auto |
| 🐰 lapin | 🚲 vélo |
| 🐟 poisson | 📖 livre |
| 🐦 oiseau | 🪑 chaise |
| 🐝 abeille | 🏠 maison |
| 🦋 papillon | 🌙 lune |
| 🐌 escargot | ⭐ étoile |
| 🐸 grenouille | 🤖 robot |
| 🐢 tortue | 🎁 cadeau |
| 🐜 fourmi | 🔑 clé |
| 🐮 vache | 🔔 cloche |
| 🐴 cheval | 🚢 bateau |
| 🐋 baleine | 🚂 train |
| 👶 bébé | 🚀 fusée |
| 🌳 arbre | 🎸 guitare |
| 🌴 palmier | 🔨 marteau |
| 🌵 cactus | ⌚ montre |
| 🪴 plante | 💎 diamant |
| 🐞 coccinelle | 🪨 roche |

### Flotte ou coule ? — 5 à 7 ans

Clé `flotte` · une image et son mot · 20 + 20 pancartes

Écarté exprès : ce qui flotte ou coule selon sa forme ou ce qu'il contient (bol, tasse, bouteille, canette, papier d'aluminium, coquillage, demi-noix de coco, citrouille évidée) ; ce qui flotte puis s'imbibe (papier, pain, maïs soufflé, éponge) ; ce qui est fait tantôt d'une matière, tantôt d'une autre (cuillère) ; ce qui change d'une fois à l'autre (œuf, orange, carotte, tomate, savon, tranche de melon, vélo à gros pneus). Le bateau reste : il est fait pour flotter. À essayer dans une bassine avant de valider : aubergine, concombre, arachide dans sa coque, laitue, poivron et champignon côté flotte ; patate et raisins côté coule.

| Vert : flotte | Rose : coule |
| --- | --- |
| 🍎 pomme | 🪨 roche |
| 🍆 aubergine | 🔑 clé |
| 🥒 concombre | 🪙 pièce |
| 🥜 arachide | 🗿 statue |
| 🧊 glaçon | ⚓ ancre |
| 🍃 feuille | 🔨 marteau |
| 🪶 plume | 🔔 cloche |
| 🪵 bûche | 💍 bague |
| 🎈 ballon | 💎 diamant |
| 🎾 balle de / tennis | 🔒 cadenas |
| 🏀 ballon de / basket | 🧲 aimant |
| 🦆 canard | 🧱 brique |
| 🦢 cygne | 🔩 boulon |
| 🛶 canot | 🥇 médaille |
| ⛵ voilier | 🔋 pile |
| 🚢 bateau | 📱 téléphone |
| 🩴 gougoune | ⌚ montre |
| 🥬 laitue | 🪝 crochet |
| 🫑 poivron | 🥔 patate |
| 🍄 champignon | 🍇 raisins |

### Mammifère ou oiseau ? — 8 à 10 ans

Clé `mammifere-oiseau` · un mot seul · 20 + 20 pancartes

Écarté exprès : tout animal qui n'est ni l'un ni l'autre (poissons, grenouilles, reptiles, insectes) et les noms qui désignent aussi autre chose (kiwi, cardinal, huard). À regarder : chauve-souris, baleine, dauphin et phoque côté mammifère ; pingouin et autruche côté oiseau.

| Vert : mammifère | Rose : oiseau |
| --- | --- |
| chien | poule |
| chat | canard |
| vache | oie |
| cheval | cygne |
| lapin | aigle |
| souris | hibou |
| baleine | pigeon |
| dauphin | moineau |
| chauve- / souris | corneille |
| ours | mouette |
| loup | perroquet |
| renard | pingouin |
| singe | autruche |
| éléphant | flamant |
| girafe | paon |
| castor | dinde |
| écureuil | colibri |
| marmotte | hirondelle |
| phoque | merle |
| orignal | toucan |

### Solide ou liquide ? — 8 à 10 ans

Clé `solide-liquide` · un mot seul · 20 + 20 pancartes

Écarté exprès : ce qui se verse sans être liquide (sable, farine, sucre, sel) ; ce qui est épais ou mou au point de se discuter (miel, ketchup, yogourt, dentifrice, beurre) ; ce qui fond dans la main (glaçon, neige, chocolat, crème glacée) ; les gaz ; les mots à deux sens (verre, glace, café, thé, tisane, bouillon : la boisson, ou les feuilles et le cube).

| Vert : solide | Rose : liquide |
| --- | --- |
| roche | eau |
| bûche | lait |
| fer | jus |
| brique | huile |
| bille | vinaigre |
| os | encre |
| dent | pluie |
| clou | larme |
| marteau | sirop |
| table | limonade |
| chaise | essence |
| crayon | flaque |
| caillou | sueur |
| diamant | sève |
| acier | pétrole |
| planche | rosée |
| cuillère | goutte |
| clé | boisson |
| statue | potion |
| coquille | sang |

### Attiré par l'aimant ? — 8 à 10 ans

Clé `aimant` · un mot seul · 20 + 20 pancartes

Côté oui : seulement des objets toujours en fer ou en acier, plusieurs par leur nom même. Côté non : seulement des choses qui ne sont pas du tout en métal. Écarté exprès : tous les autres métaux et ce qui est fait tantôt d'un métal, tantôt d'un autre (clé, pièce, cuillère, canette, casserole, cloche, bijoux, vis, boulon, ancre) ; ce qu'un jeu fabrique en n'importe quoi (épée, armure) ; l'aimant lui-même ; le sable, la roche et la brique (certains contiennent du fer) ; les mots qui ont un second sens en métal (trombone, punaise, aiguille, plume, bougie, corde, laine). À confirmer : aucun métal côté non, donc la règle ne dit pas encore qu'un métal peut ne pas être attiré ; « agrafe » plutôt que « broche ».

| Vert : oui | Rose : non |
| --- | --- |
| clou | bois |
| agrafe | papier |
| ciseaux | plastique |
| marteau | verre |
| ressort | caoutchouc |
| scie | tissu |
| hache | coton |
| tournevis | carton |
| enclume | cuir |
| rail | pomme |
| fer | chaussette |
| fer à / cheval | tuque |
| fil de fer | mitaine |
| limaille / de fer | gomme |
| hameçon | feuille |
| lame de / patin | craie |
| chaîne / de vélo | savon |
| coffre- / fort | coquillage |
| boulet / de canon | diamant |
| locomotive | éponge |

## Anglais

### Le mot va avec l'image ? — 5 à 7 ans

Clé `image-mot` · une image et son mot · mots en anglais · 20 + 20 pancartes

Vingt premiers mots. Chaque mot est montré une fois sous sa propre image (oui) et une fois sous l'image de son voisin (non) : ni le mot ni l'image ne donne la réponse à lui seul.

| Vert : oui | Rose : non | Ce qui serait juste |
| --- | --- | --- |
| 🐱 cat | 🐶 cat | 🐶 dog |
| 🐶 dog | 🐱 dog | 🐱 cat |
| 🐟 fish | 🐦 fish | 🐦 bird |
| 🐦 bird | 🐟 bird | 🐟 fish |
| 🐮 cow | 🐷 cow | 🐷 pig |
| 🐷 pig | 🐮 pig | 🐮 cow |
| 🦆 duck | 🐸 duck | 🐸 frog |
| 🐸 frog | 🦆 frog | 🦆 duck |
| 🍎 apple | 🍌 apple | 🍌 banana |
| 🍌 banana | 🍎 banana | 🍎 apple |
| 🥚 egg | 🥛 egg | 🥛 milk |
| 🥛 milk | 🥚 milk | 🥚 egg |
| 🌞 sun | 🌙 sun | 🌙 moon |
| 🌙 moon | 🌞 moon | 🌞 sun |
| 🌳 tree | 🌷 tree | 🌷 flower |
| 🌷 flower | 🌳 flower | 🌳 tree |
| 🚗 car | 🚌 car | 🚌 bus |
| 🚌 bus | 🚗 bus | 🚗 car |
| 🎩 hat | 👟 hat | 👟 shoe |
| 👟 shoe | 🎩 shoe | 🎩 hat |

### Animal ou nourriture ? — 8 à 10 ans

Clé `animal-nourriture` · un mot seul · mots en anglais · 20 + 20 pancartes

Écarté exprès : les mots qui sont les deux (chicken, fish, turkey, lamb, duck, rabbit), les boissons (milk, juice, water) et les mots qui ont un autre sens (orange, hot dog).

| Vert : animal | Rose : nourriture |
| --- | --- |
| cat | apple |
| dog | banana |
| bird | bread |
| horse | cheese |
| cow | egg |
| pig | cake |
| sheep | rice |
| zebra | soup |
| mouse | pizza |
| bear | pasta |
| lion | meat |
| tiger | butter |
| monkey | honey |
| frog | carrot |
| snake | potato |
| bee | tomato |
| wolf | lemon |
| fox | cookie |
| whale | candy |
| owl | sandwich |

### Le mot et sa traduction vont ensemble ? — 8 à 10 ans

Clé `traduction` · deux mots, l'un sous l'autre · mots en anglais · 20 + 20 pancartes

Vingt mots qui n'ont qu'une traduction simple, justes une fois et échangés une fois avec leur voisin. Écarté exprès : les couleurs des pots (green, pink), yes et no (ce sont les réponses), les mots à plusieurs traductions (big, nice, hello).

| Vert : oui | Rose : non | Ce qui serait juste |
| --- | --- | --- |
| black = noir | black = blanc | black = noir |
| white = blanc | white = noir | white = blanc |
| red = rouge | red = bleu | red = rouge |
| blue = bleu | blue = rouge | blue = bleu |
| mother = mère | mother = père | mother = mère |
| father = père | father = mère | father = père |
| sister = sœur | sister = frère | sister = sœur |
| brother = frère | brother = sœur | brother = frère |
| boy = garçon | boy = fille | boy = garçon |
| girl = fille | girl = garçon | girl = fille |
| sun = soleil | sun = lune | sun = soleil |
| moon = lune | moon = soleil | moon = lune |
| day = jour | day = nuit | day = jour |
| night = nuit | night = jour | night = nuit |
| hand = main | hand = pied | hand = main |
| foot = pied | foot = main | foot = pied |
| hot = chaud | hot = froid | hot = chaud |
| cold = froid | cold = chaud | cold = froid |
| door = porte | door = fenêtre | door = porte |
| window = fenêtre | window = porte | window = fenêtre |

## Français

### Le ou la ? — 5 à 7 ans

Clé `le-la` · une image et son mot · 20 + 20 pancartes

Seulement des noms qui commencent par une consonne (pas de « l' »). Écarté exprès : les noms à deux genres selon le sens (livre, tour, manche, vase) ou selon l'usage et la région (sandwich, bus, trampoline, job) ; les images qu'on peut nommer par un nom de l'autre genre (la poule, qui est aussi « le poulet »).

| Vert : le | Rose : la |
| --- | --- |
| 🐱 chat | 🐮 vache |
| 🐶 chien | 🍐 poire |
| 🐰 lapin | 🐭 souris |
| 🐟 poisson | 🐸 grenouille |
| 🐴 cheval | 🐢 tortue |
| 🐷 cochon | 🐋 baleine |
| 🐑 mouton | 🦒 girafe |
| 🦁 lion | 🐜 fourmi |
| 🐵 singe | 🦄 licorne |
| 🦆 canard | 🌙 lune |
| 🌞 soleil | 🌷 fleur |
| ⚽ ballon | 🍎 pomme |
| 🚲 vélo | 🍌 banane |
| 🚂 train | 🍓 fraise |
| 🚢 bateau | 🥕 carotte |
| 🚚 camion | 🏠 maison |
| 🎂 gâteau | 🚪 porte |
| 🍞 pain | 🔑 clé |
| 🧀 fromage | 🎸 guitare |
| 🎩 chapeau | 🚀 fusée |

### Nom ou verbe ? — 8 à 10 ans

Clé `nom-verbe` · un mot seul · 20 + 20 pancartes

Les verbes sont des infinitifs qui ne sont jamais un nom ; les noms ne sont jamais une forme de verbe. Écarté exprès : rire, dîner, devoir, pouvoir, manger, lancer, marcher (une faute au basket) et leurs pareils ; des noms comme porte, marche, danse, neige, livre, lit. La plupart des noms finissent comme un infinitif (cahier, plaisir, miroir, frère) : la terminaison ne dit rien.

| Vert : nom | Rose : verbe |
| --- | --- |
| cahier | chanter |
| panier | sauter |
| pompier | dessiner |
| fermier | jouer |
| soulier | nager |
| collier | fermer |
| hiver | donner |
| plaisir | chercher |
| miroir | trouver |
| tiroir | écouter |
| frère | regarder |
| lumière | courir |
| rivière | finir |
| arbre | choisir |
| maison | grandir |
| jardin | ouvrir |
| oiseau | vendre |
| chanson | attendre |
| soleil | répondre |
| château | écrire |

### Masculin ou féminin ? — 8 à 10 ans

Clé `masculin-feminin` · un mot seul · 20 + 20 pancartes

Noms écrits sans article, plusieurs avec une terminaison trompeuse (musée, trophée, squelette, peau, photo). Écarté exprès : ce que « le ou la » écarte, et les noms qui commencent par une voyelle et changent de genre dans la langue de tous les jours (avion, autobus, escalier, hôpital, orage, argent, arbre). À confirmer : trois masculins à voyelle initiale restent (oiseau, éléphant, océan), pour que la première lettre ne donne pas la réponse.

| Vert : masculin | Rose : féminin |
| --- | --- |
| fromage | plage |
| nuage | cage |
| village | image |
| garage | souris |
| musée | fourmi |
| trophée | dent |
| problème | main |
| téléphone | mer |
| squelette | fleur |
| silence | peau |
| bonheur | eau |
| poisson | forêt |
| camion | nuit |
| crayon | maison |
| vélo | leçon |
| fleuve | chanson |
| oiseau | photo |
| éléphant | école |
| océan | étoile |
| monde | idée |
