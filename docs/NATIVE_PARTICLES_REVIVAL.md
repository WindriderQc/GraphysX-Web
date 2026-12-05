# Bibliothèque d’effets TV3D

L’[extension d’animation des émetteurs](EMITTER_ANIMATION_REVIVAL.md) ajoute maintenant l’étude `test.TVPJ` et son JPEG d’origine : **34 variantes, 64 émetteurs sources et 14 images originales**. Ses clés d’émetteur restent distinctes des courbes d’âge ci-dessous. Trois reconstructions optionnelles et nommées séparément permettent d’utiliser les liaisons encore non retrouvées; elles ne comptent pas comme des DDS récupérés. Le manifeste v2 publie l’ensemble, et les URL v1 restent inchangées. Les paragraphes suivants conservent le périmètre de la première bibliothèque.

Ouvrir **Accueil → Archives → Effets TV3D** ou `?app=native-particles`. Choisir un préréglage, mettre en pause, avancer de 0,1 seconde ou rejouer. Les effets uniques s’arrêtent après leur dernière particule; leur répétition est facultative. La visite commence avec `firetrail_01`, une boucle source; l’aperçu avance de 1,25 seconde pour les boucles et de 0,35 seconde pour les effets uniques. Le cadrage réserve la place des contrôles et tient compte du déplacement et de la taille des particules sur leur durée de vie, y compris avant la première particule à la réouverture dans le Studio.

**Ouvrir dans le Studio** garde le même document v2 : les 33 groupes, les 63 émetteurs, les objets masqués et les modifications. Enregistrer une scène nommée dans **Mes créations** permet de la retrouver dans ce navigateur. Le JSON reste exportable. La sauvegarde conserve les paramètres et le germe aléatoire; elle ne capture pas les particules en vol. Lors d’une réouverture, **Simuler** relance les émetteurs actifs. Les huit préréglages actuels restent disponibles, suivis des 63 émetteurs nommés TV3D.

## Sources et résultats du décodage

Les [références publiées](../public/assets/ports/native-particles-v1.json) et les [fixtures](../scripts/fixtures/native-particles/sources.json) épinglent 53 fichiers : 16 documents TVPJ, 19 fichiers TVP, 13 DDS et cinq sources C++/SDK. Les 19 TVP représentent 17 empreintes distinctes. Les trois binaires auparavant opaques deviennent des variantes sélectionnables. Les mêmes noms TVPJ/TVP ne garantissent pas les mêmes paramètres : `shot2`, par exemple, passe d’un intervalle de 200 à 20 ms, avec une autre texture et une autre vitesse. Les deux versions restent séparées.

Les 16 documents TVPJ conservent leurs 29 émetteurs et leur attracteur lisible. Les 17 variantes compilées ajoutent 34 émetteurs : **33 variantes et 63 émetteurs**, sans les compter comme 33 mondes historiques supplémentaires. Cette bibliothèque est une fonctionnalité du moteur; le recensement historique reste à 54 fiches.

Le [lecteur TVP](../scripts/decode-native-tvp.mjs) lit uniquement la révision épinglée : signature `0x13151719`, blocs TVPS/TVPE/TVES/PPKF/TVT2, enregistrements complémentaires et table de chaînes révision 12. Il contrôle tailles, bornes, identités, références, nombres finis et types établis. Les cas tronqués ou inconnus sont refusés. Les flags D3D de mélange sont conservés. Les données de rotation/mesh/path et l’attracteur compilé TVPA restent disponibles sous forme brute; leur interprétation native complète n’est pas établie. Cet attracteur compilé n’est pas appliqué comme s’il était identique à celui du XML.

Les 13 DDS restent intacts. Leurs décodages PNG RGBA sont publiés sous une nouvelle URL versionnée, avec empreintes du fichier, dimensions et empreinte des pixels décompressés. La vérification portable décompresse indépendamment les PNG et compare les pixels épinglés. La commande locale `--audit-source` compare aussi les octets de l’archive et les pixels issus des DDS via Pillow, en lecture seule.

## Adaptations et recherches restantes

- Intégrateur actuel déterministe à 120 Hz, réflexion de l’axe Z et échelle de présentation 0,1. Les paramètres sources restent visibles. Les préréglages actuels gardent leur comportement et leurs sprites procéduraux.
- Budget actuel de 600 particules par émetteur. Les capacités originales de 1 000/1 500 restent dans les références. Les émissions uniques et les boucles utilisent les intervalles, durées, vitesses, volumes, gravités et clés sources dans ce budget.
- Billboards instanciés pour afficher les grands sprites sans dépendre de la limite GPU de taille des points. Les paramètres de profondeur et de test alpha sont conservés; COLOR et ADDALPHA utilisent les mélanges adaptés indiqués. Le champ `particleChange` reste conservé : le moteur actuel applique les courbes RGBA, sans prétendre reproduire les changements automatiques ALPHA/COLOR/NO du solveur TV3D. Le générateur aléatoire et le solveur TV3D ne sont pas reproduits pixel pour pixel.
- L’attracteur XML conserve l’adaptation de force documentée par la reprise précédente. La caméra, les commandes et la répétition facultative sont des outils actuels d’inspection.
- `clumpy_blurry.dds`, `flash3.dds` et `e1impact.dds` ne sont pas retrouvés dans les ressources épinglées. Leurs liaisons restent explicites; une croix magenta les signale. « Non retrouvé » ne signifie pas que toutes les copies et tous les conteneurs d’archives sont épuisés.

Les anciens fichiers et URL publiés restent inchangés. Rien ici n’autorise à supprimer l’archive, à exécuter les anciens binaires ou à déclarer une fidélité native complète.

Une recherche élargie compare aussi **85 chemins TVP/TVPJ** dans l’archive GraphysX et le datalake local : 34 empreintes distinctes, dont les 33 documents/variantes ci-dessus et l’étude `Yanik C++ BCKUP/Media/textures n else/effects/test.TVPJ`. Cette étude et `auto2.jpg` ont maintenant une [intégration documentée](EMITTER_ANIMATION_REVIVAL.md), avec clés d’émetteur, adaptation explicite de l’intervalle zéro et accès au Studio. Le [registre](revival-status.json) conserve leurs empreintes et les limites natives restantes. L’audit supplémentaire des conteneurs décrit ses résultats et ses zones non couvertes sans conclure à une disparition définitive des trois DDS.

## Vérification

`node scripts/vendor-native-particles.mjs --check` contrôle les fixtures, PNG et deux manifestes sans disque E: ni Python. `--audit-source` ajoute la comparaison locale avec l’archive. `--decode-textures` sert uniquement à régénérer explicitement les nouveaux PNG et leurs empreintes.

[Contrats Node](../test/native-particles.test.mjs) : tous les fichiers compilés, rejets malformés, pixels, paramètres, listes API/validateur, budget, déterminisme, fin d’effet, boucles, changement de famille, billboards/sélection et enveloppes de cadrage.

[Parcours navigateur](../scripts/smoke-native-particles.mjs) : 33 choix, coins réellement projetés des billboards sur leur durée de vie, 13 images, pause/pas/rejeu, quatre formats d’écran, modifications préservées, sauvegarde nommée et redémarrage réel du navigateur. [Cycle de vie](../scripts/smoke-native-particles-lifecycle.mjs) : cinq barrières de propriété et d’échec de chargement. Le moteur partagé impose aussi la suite locale complète. Les reçus de la livraison distinguent cette qualification, CI, révision publique et vérification après activation.
