# Laboratoire d’entrées et appareils

Ouvrir **Accueil → Archives → Laboratoire** ou `?app=device-lab`. Choisir un profil, explorer ses commandes, puis **Ouvrir dans le Studio** pour modifier et sauvegarder l’instantané du banc dans **Mes créations**.

Le **Banc actuel** porte le laboratoire 2D du prototype Web dans une présentation 3D actuelle, construite avec des objets v2 ordinaires. Deux compositions natives distinctes sont également disponibles : **SerialComm · Unity** et **ArduinoCtrl · Unity**, documentées dans [la reprise Unity](UNITY_DEVICE_SCENES.md). La scène sauvegardée conserve les objets, angles, couleurs et modifications; elle ne transporte pas une session de protocole, des traces ou des connexions.

| Profil | Sources et comportement retrouvé | Limites explicites |
| --- | --- | --- |
| PhysX Robot | ArduinoGUI et firmware PhysXRobot, quatre octets `10 cmd pin valeur`, commandes 2/4/6/8, identification 128, sonar 129/130 | Broche 8 et valeurs 0/1 du prototype Web diffèrent du firmware retrouvé : pin 11/A5, valeur 255 pour HIGH. |
| BallZ18 COMOK | `ArduinoComm.cs`, requête d’identification quatre octets, attente COMOK puis lecture CSV | Firmware COMOK exact non établi. `SerialComm.cs` est un stub, pas un pilote complet. |
| Scene3D | `ArduinoCtrl.h`, cinq octets avec terminaison 04 | Aucun scan COM ni transport de l’ancien constructeur n’est exécuté. |
| MeArm | `MeArmUnity.ino`, H/A/a/z/x/c/v, angles initiaux 90/90/90/25 | x/c/v ne réaffectaient pas les valeurs dans le firmware. La simulation corrige cette intention. A/a agit sur la LED; potentiomètre, timing et mécanique ne sont pas reproduits. |
| AtmelCubx | `MainCubx.cpp`, extrait en lecture seule de `AtmelCubx63_2003.rar`, D/E + index brut, S + HHMM, C + adresse ASCII + début/fin HHMM + état | Quatre paires d’alarmes et valeurs initiales viennent du prototype Web; le dialogue natif expose huit alarmes. `AtmelCard.cpp` est un stub. L’exécution électronique reste ouverte. |

Le sonar conserve les **182 angles natifs** (91 aller + 91 retour, pas de 2°), avec des distances synthétiques. Toutes les réponses RX et confirmations sont fabriquées et étiquetées comme telles. L’historique est borné à 20 lignes. Les commandes sont limitées au profil compatible; les mouvements du robot et la lampe MeArm demandent d’armer la simulation. Une perte de focus désarme et libère les entrées. Le clavier est ignoré dans les champs de saisie et les contrôles usuels.

Le moniteur conserve les images originales, leur taille de 145/25 pixels, le déplacement de 50 pixels, la zone morte manette de 0,19 et Y inversé. Les axes clavier sont un ajout actuel; les commandes du moniteur ne pilotent pas le robot. Il est lu à chaque frame partagée; seul son texte est rafraîchi à 10 Hz. Aucun second moteur de rendu ou boucle d’animation.

Les [empreintes publiées](../public/assets/ports/device-lab-v2.json) lient 14 fichiers de preuve et quatre images. Les fixtures gardent leurs octets et encodages natifs. `node scripts/vendor-device-lab.mjs --check` vérifie les fixtures et images sans accès aux archives. `--audit-source` compare aussi les sources locales en lecture seule; l’extraction RAR passe les octets sur stdout et ne modifie pas le conteneur.

Les contrats Node et `npm run smoke:device-lab` couvrent les profils, trames, entrées, servos, alarmes, garde des mondes étrangers, contrôles mobiles et un instantané édité sauvegardé puis rouvert après un redémarrage réel du navigateur. Les résultats observés, captures inspectées, révision publiée et garde des archives doivent figurer dans le reçu de livraison. Une réception matérielle ne peut pas être déduite de ces tests.

Les **54 fiches historiques ont maintenant un accès ou un sous-ensemble actuel**. Ce nombre mesure le rapprochement du catalogue. Les limites de fidélité et travaux restants restent explicites dans chaque fiche; il n’autorise aucune suppression d’archive.
