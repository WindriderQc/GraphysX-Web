# Étude d’animation des émetteurs et images non retrouvées

L’étude est accessible par **Accueil → Archives → Effets TV3D**, dans le groupe **Étude retrouvée · Émetteur animé**, ou par `?app=native-particles&effect=emitter-motion-study&intro=0`. Le curseur **Explorer l’animation** met en pause et revient au temps choisi. Le clavier Home revient exactement au début; les flèches changent le temps par pas de 0,05 s. **+ 0,1 seconde**, **Animer** et **Rejouer** utilisent l’horloge commune du monde.

**Ouvrir dans le Studio** conserve la scène entière, ses objets masqués et les modifications. Le Studio simple permet de déplacer, simuler et sauvegarder l’étude dans **Mes créations**. En **Mode complet**, la section **Emitter** offre son préréglage, le débit (**Rate**), la vitesse (**Speed**), la durée de vie (**Lifetime**) et la taille. Elle propose aussi les quatre choix utilisant les trois images reconstruites. Ces choix sont des identifiants de préréglages ordinaires, sauvegardables; aucun second lecteur ne conserve l’animation hors du document.

La bibliothèque compte **34 variantes et 64 émetteurs sources**. Ses **16 images sources** comprennent 13 DDS du projet, deux DDS du SDK et le JPEG de l’étude. Les quatre choix de reconstruction gardent le suffixe `-reconstructed-v1`. Les 76 identifiants de préréglage restent valides.

## Fichier retrouvé et interprétation

Les deux [fixtures](../scripts/fixtures/emitter-animation/sources.json) conservent les octets de :

- `Yanik C++ BCKUP/Media/textures n else/effects/test.TVPJ`, 708 octets, SHA-256 `494ec7387861b9861ac30732e8375cc2c8cef78e8cd23dc60832cfbfaff43249`.
- `auto2.jpg` dans ce même dossier, 1 779 octets, SHA-256 `9bcd44b426864498270a0d71df75497322d77b893605b7d54b9d0dc8d417ac5a`.

Le fichier contient un émetteur de 64 particules, vert initialement, avec direction Z et puissance 100, durée de vie 1 et intervalle de génération 100 ms. Son unique clé d’émetteur, à `key="1"`, donne une couleur rouge, une direction et une puissance nulles, une durée de vie 1 et un intervalle nul. Il n’a aucune courbe d’âge des particules. Le [lecteur](../scripts/vendor-emitter-animation.mjs) garde ces deux types de clés distincts et refuse les valeurs non finies, dimensions incorrectes, durées invalides et clés dupliquées ou désordonnées.

Les déclarations SDK déjà épinglées, `CTVParticleSystem.h` et `tv_types.h`, distinguent `SetEmitterKeyFrames` et `SetParticleKeyFrames`. `SetEmitterSpeed` prend un intervalle en millisecondes. Les huit champs du masque d’émetteur sont position locale, direction, couleur par défaut, rayon, intervalle, durée de vie, puissance et taille de boîte. Ces déclarations ne fournissent pas l’implémentation native du solveur.

L’adaptation actuelle est donc explicite : les valeurs de départ forment une clé implicite à zéro, la dernière clé donne une période d’une seconde et le drapeau de boucle source répète cette période. La clé terminale est échantillonnée aux limites exactes. L’intervalle zéro atteint un **débit borné de 2 000 particules/s**, avec le pool borné du moteur et sa capacité source par défaut de 64; aucun calcul infini n’est introduit. Cela ne constitue pas une mesure du comportement binaire TV3D.

L’origine, la vitesse initiale, la couleur et la durée de vie sont capturées à la naissance de chaque particule. Les clés suivantes affectent les nouvelles particules; elles n’entraînent pas les anciennes avec l’émetteur. La gravité et les champs de forces continuent à agir normalement. Le débit, la vitesse et la durée de vie modifiés dans le Studio composent avec les courbes; la direction ajoute un décalage relatif à la direction source. Les paramètres et le germe sont sauvegardés. La phase vivante n’est pas capturée : une réouverture repart à zéro, puis **Simuler** fait avancer l’étude.

Le JPEG est décodé en PNG sans modifier ses pixels. Son fond noir opaque produisait des cartes noires dans l’adaptation COLOR. Le matériau de cette étude dérive une couverture du maximum RGB pour son fond noir, puis déprémultiplie sa couleur avant le mélange alpha pour éviter une double atténuation du bord. Le fichier source et son décodage restent inchangés. Cette règle actuelle est distincte d’une fidélité native pixel pour pixel.

## Recherche des trois DDS

Le relevé initial couvre 496 chemins de conteneurs, 333 empreintes distinctes
et 53 311 entrées lisibles. La lecture de `TEXTURE.PAK` ajoute 26 noms. Les
trois DDS n’apparaissaient pas dans ces index. [Relevé initial](../scripts/fixtures/emitter-animation/texture-search.json)

Le 11 décembre, l’installateur `Deps/setup65-full.exe` du dépôt historique a
été ouvert avec `innoextract` en lecture seule. Parmi ses 336 entrées,
`app/tools/particleeditor/particles` contient `clumpy_blurry.dds` et
`flash3.dds`, images d’origine de l’éditeur TrueVision3D. Le projet Machina
reste la source nommée dans les TVP/TVPJ. Cinq autres DDS ont des octets
identiques entre le SDK et les ressources GraphysX, tandis que les deux
`ring.dds` diffèrent. Les textures intégrées sont identifiées comme des éditions
SDK. L’identité octet pour octet des copies Machina reste indéterminée.
[Empreintes et chemins des membres](../scripts/fixtures/emitter-animation/sdk-textures.json)

`expl1` et `compiled-impact1` chargent le nuage du SDK. `compiled-shot1`
charge son éclair. `compiled-shot2` conserve le lien vers
`Resources/space_textures/Sprite/e1impact.dds` et démarre avec l’anneau
reconstruit. **Afficher la reconstruction** alterne entre cet anneau et
la croix magenta de la vue source. Les effets qui disposent d’une image
retrouvée démarrent avec leur image source. Le Studio conserve l’identifiant
de préréglage choisi.

Le [lecteur d’index reproductible](../scripts/audit-native-particle-textures.py) fonctionne avec Python standard et 7-Zip : `python scripts/audit-native-particle-textures.py --nested-original`. Les chemins de l’archive, du datalake et de sortie sont configurables; la sortie doit rester hors des deux sources. `--local-header-scan` ajoute explicitement le relevé coûteux d’un ZIP incomplet. Il conserve les erreurs CRC et n’exécute aucun programme archivé. Les inventaires détaillés restent locaux, afin de ne pas publier les noms de membres sans rapport avec cette recherche.

Le ZIP Unity de 4 294 967 295 octets n’a pas de répertoire central lisible. Un relevé supplémentaire reconnaît 14 635 en-têtes locaux, sans ces noms; ce n’est ni une récupération complète du ZIP ni une validation de ses contenus. Cinq conteneurs imbriqués de l’archive originale échouent au contrôle CRC. Les fichiers vides, formats non reconnus, autres conteneurs imbriqués et copies hors ligne restent conservés et signalés. Une absence de résultat dans ce périmètre n’établit pas une perte définitive.

Trois images procédurales actuelles permettent néanmoins d’utiliser les effets : un nuage doux, un éclair rayonnant et un anneau d’impact. Elles sont générées par le code, avec algorithmes, dimensions, empreintes des fichiers et des pixels dans les [références v2](../public/assets/ports/native-particles-v2.json). Aucune ne reçoit une empreinte originale inventée; `originalSha256` reste nul. Un fichier trouvé sur Internet avec le même nom ne prouverait pas l’identité de l’ancien média.

## Conservation et réception

Les deux DDS du SDK sont documentés dans la publication
`/assets/ports/native-particles-v3.json` et servis en PNG sous
`/assets/particles/native-v2/`. Les manifestes v1 et v2 restent accessibles
à leurs adresses d’origine. **Références publiées précédemment** ouvre le v2.

`node scripts/vendor-emitter-animation.mjs --check` reproduit les
métadonnées, les reconstructions et les empreintes avec les fixtures.
`--audit-source` contrôle les sources accessibles de GraphysX et les pixels
décodés, avec Pillow. `--decode-sdk-textures` régénère les deux PNG à partir
des DDS épinglés. L’extraction et les comparaisons avec l’installateur
s’effectuent dans un dossier de travail séparé.

Les [contrats Node](../test/emitter-animation.test.mjs) couvrent la séparation des clés, les champs interpolés, les limites et boucles, le déterminisme, les paramètres par naissance, les modifications du Studio, les enveloppes de cadrage, les pixels et les identifiants exacts. Le [parcours navigateur](../scripts/smoke-emitter-animation.mjs) utilise les commandes clavier réelles, les choix source/reconstruction, quatre formats, le vrai sélecteur de préréglages du Studio et une sauvegarde modifiée rouverte après redémarrage du navigateur. Les barrières de propriété et de chargement restent couvertes par le parcours de cycle de vie existant.

Le changement du moteur partagé impose la suite locale complète. Les résultats CI, la révision publique, les fichiers effectivement servis, les captures inspectées et le contrôle de conservation sont rapportés séparément dans la PR et les reçus `output/emitter-animation-revival/`. Les tests logiciels ne valent pas réception matérielle ni certification du solveur TV3D.
