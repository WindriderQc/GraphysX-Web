# Laboratoire d’entrées et appareils

Ouvrir **Accueil → Archives → Laboratoire** ou `?app=device-lab`. Choisir un profil, explorer ses commandes, puis **Ouvrir dans le Studio** pour modifier et sauvegarder l’instantané du banc dans **Mes créations**.

Le **Banc actuel** porte le laboratoire 2D du prototype Web dans une présentation 3D actuelle, construite avec des objets v2 ordinaires. Deux compositions natives distinctes sont également disponibles : **SerialComm · Unity** et **ArduinoCtrl · Unity**, documentées dans [la reprise Unity](UNITY_DEVICE_SCENES.md). La scène sauvegardée conserve les objets, angles, couleurs et modifications; elle ne transporte pas une session de protocole, des traces ou des connexions.

| Profil | Sources et comportement retrouvé | Limites explicites |
| --- | --- | --- |
| PhysX Robot | ArduinoGUI et firmware PhysXRobot, quatre octets `10 cmd pin valeur`, commandes 2/4/6/8, identification 128, test A5 et servo 127, sonar 129/130 | Numérotation Uno, distances synthétiques et pose du banc adaptée. |
| BallZ18 COMOK | `ArduinoComm.cs`, requête d’identification quatre octets, attente COMOK puis lecture CSV | Firmware COMOK exact non établi. `SerialComm.cs` est un stub, pas un pilote complet. |
| Scene3D | `ArduinoCtrl.h`, cinq octets avec terminaison 04 | Aucun scan COM ni transport de l’ancien constructeur n’est exécuté. |
| MeArm | `MeArmUnity.ino`, H/A/a/z/x/c/v, angles initiaux 90/90/90/25 | x/c/v ne réaffectaient pas les valeurs dans le firmware. La simulation corrige cette intention. A/a agit sur la LED; potentiomètre, timing et mécanique ne sont pas reproduits. |
| AtmelCubx | `MainCubx.cpp`, extrait en lecture seule de `AtmelCubx63_2003.rar`, D/E + index brut, S + HHMM, C + adresse ASCII + début/fin HHMM + état | Quatre paires d’alarmes et valeurs initiales viennent du prototype Web; le dialogue natif expose huit alarmes. `AtmelCard.cpp` est un stub. L’exécution électronique reste ouverte. |

Le sonar conserve les **182 angles natifs** (91 aller + 91 retour, pas de 2°), avec des distances synthétiques. Les profils historiques de simulation émettent des réponses RX synthétiques, et la carte RTC rejoue le ping défini dans son firmware. L’historique est borné à 20 lignes. Les mouvements du robot et la lampe MeArm demandent d’armer la simulation. Une perte de focus désarme et libère les entrées. Le clavier est ignoré dans les champs de saisie et les contrôles usuels.

## PhysX Robot

Dans **Banc actuel → PhysX Robot**, le témoin A5 reçoit `10 7F 13 FF`
pour l’allumage et `10 7F 13 00` pour l’arrêt. Le banc prend une Arduino
Uno comme référence, avec A5 = 19. `ArduinoGUI.cs` envoie 255 pour HIGH.
`PhysXRobot.ino:67–106` imprime `TEST pin Set-Ok` à l’allumage et `-Ok`
à l’arrêt.

Après **Armer la simulation**, le curseur du sonar envoie `10 7F 0B angle`
de 0 à 180°. Le sélecteur 11 désigne la commande du servo. `SonicSensor.h`
attache le servo à A2 et le recentre à 90° au démarrage et après le balayage.
Le Studio garde l’orientation de la flèche et la couleur du témoin. Les deux
commandes de virage 4 et 6 appellent `turn()` dans `Robot.h`. `Vehicule.h`
donne les mêmes vitesses +255 et −255 aux moteurs pour les deux commandes.
Les réponses du banc sont simulées.

Les empreintes de la [publication v2](../public/assets/ports/device-lab-v2.json)
fixent le firmware et le sonar. Dans `GraphysX/ArduinoGUI/ArduinoCode/PhysXRobot`,
les deux fichiers complémentaires `Robot.h` et `Vehicule.h` ont respectivement
les SHA-256 `73a2212ee4a47c92680abb2d1c148b69c501d7133c90d761c34c330df4d9bb98`
et `6f68492269916e511fcd7edccfffed841f6d73fc8dbce8571860d95c4c464b57`.

## Commandes 3D Atmel de 2003

Le panneau d’accueil CubX Atmel ouvre le profil **AtmelCubx** sur les huit
commandes du chargeur de 2003. Le C++ enregistre huit billboards de
206 × 205, séparés par 150 unités, de X −500 à X 550 à Y 750. La copie de
`ClosedIc.bmp` et celle d’`OpenedIcon.bmp` concordent avec les bitmaps
publiés. Le blanc est la couleur transparente du chargeur.

Un clic sur le modèle bascule l’image et envoie la trame simulée D ou E avec
l’octet brut 0 à 7, avec les mêmes commandes accessibles au clavier dans le
panneau. Le cadrage frontal des quads est adapté au navigateur. La disposition,
les textures et le dernier état des images sont sauvegardables dans le Studio.
Le banc simule l’application Windows, avec un accusé de réception synthétique.
Le profil de la carte RTC conserve le comportement D/E distinct du firmware
retrouvé. [Empreintes et placements](../src/content/atmel-io-controls-source.json)

Le contrôle d’archive confirme les huit branches du clic C++ et les deux
bitmaps en lecture seule.

```powershell
node scripts/vendor-atmel-io-controls.mjs --check --datalake=E:/Media/Datalake
```

## Carte RTC retrouvée

Le profil **Atmel · carte RTC retrouvée** est accessible depuis le panneau
CubX Atmel ou le [laboratoire de la carte RTC](https://graphysx.specialblend.ca/?app=device-lab&profile=atmel-rtc&intro=0).
Deux archives TSO contiennent des programmes Atmel distincts. Le profil rejoue
la révision de mars 2003 de `Test.rar` avec les trames `P` → `T`,
`S` + `HHMM` et `C` + numéro ASCII + deux heures + état.
Le programme lit l’octet d’index après D puis laisse la sortie intacte.
La branche E laisse également la sortie intacte. L’autre révision,
`Atmel PGM.rar`, contient des handlers D et E dont l’activation dépend
de la configuration des ports.

L’horloge démarre à 18 h et les huit alarmes suivent les correspondances de
minute du firmware. Une alarme de début passe le bit P1 correspondant à zéro,
et l’alarme de fin le remet à un. Le registre de démarrage vaut `0x01`
selon l’affectation C. Le commentaire décrit l’intention d’éteindre toutes les
sorties. Le banc expose l’octet écrit et avance l’horloge par pas choisis.
Le Studio conserve l’état visuel des sorties. La fréquence d’horloge physique,
le circuit et le firmware COMOK exact restent à qualifier.
[Empreintes des deux archives et trois sources](../src/content/atmel-rtc-source.json) ·
[Contrôle en lecture seule](../scripts/audit-atmel-rtc.mjs)

Le moniteur conserve les images originales, leur taille de 145/25 pixels, le déplacement de 50 pixels, la zone morte manette de 0,19 et Y inversé. Les axes clavier sont un ajout actuel; les commandes du moniteur ne pilotent pas le robot. Il est lu à chaque frame partagée; seul son texte est rafraîchi à 10 Hz. Aucun second moteur de rendu ou boucle d’animation.

Les [empreintes publiées](../public/assets/ports/device-lab-v2.json) lient 14 fichiers de preuve et quatre images. Les fixtures gardent leurs octets et encodages natifs. `node scripts/vendor-device-lab.mjs --check` vérifie les fixtures et images sans accès aux archives. `--audit-source` compare aussi les sources locales en lecture seule; l’extraction RAR passe les octets sur stdout et ne modifie pas le conteneur.

Les contrats Node et `npm run smoke:device-lab` couvrent les profils, trames, entrées, servos, alarmes, garde des mondes étrangers, contrôles mobiles et un instantané édité sauvegardé puis rouvert après un redémarrage réel du navigateur. Les résultats observés, captures inspectées, révision publiée et garde des archives doivent figurer dans le reçu de livraison. Une réception matérielle ne peut pas être déduite de ces tests.

Les **54 fiches historiques ont maintenant un accès ou un sous-ensemble actuel**. Ce nombre mesure le rapprochement du catalogue. Les limites de fidélité et travaux restants restent explicites dans chaque fiche; il n’autorise aucune suppression d’archive.

## Échanges locaux et fichiers texte

Ouvrir **Rejouer un échange** dans [les scènes Unity](UNITY_DEVICE_SCENES.md) ou sur la carte RTC. **Un pas**, **Retour** et **Tout rejouer** reconstruisent la séquence depuis le démarrage. La relecture remplace la simulation correspondante. Les boutons directs restent des raccourcis synthétiques. Exporter le texte séparément pour retrouver le parcours après fermeture. Les fichiers ne sont ni transmis au serveur ni intégrés au document Studio.

Une étape par ligne, 256 étapes et 16 384 caractères au maximum. Les lignes vides et celles commençant par # sont ignorées. Importer valide la séquence sans l’exécuter. Exemples de transcription locale à adapter aux octets enregistrés sur un banc identifié.

| Cible | Étapes |
| --- | --- |
| Unity | `RX "Hello\r\n"` représente une chaîne JSON d’octets. `HEX 48 69 0A` conserve les octets bruts. |
| SerialComm | `SONAR` démarre la lecture de huit octets à la place du CSV. |
| ArduinoCtrl | `LED ON` ou `LED OFF` prépare la prochaine émission. `TIMEOUT` simule un échec de lecture dans Update. |
| RTC | `TX P`, `TX S2358`, `TX C0235900021` puis `+4` pour passer par minuit. [Transfert depuis CubX](CUBX_ATMEL.md). |

Recherche COMOK du 21 décembre 2026 dans les deux copies GraphysX (`f4cf357b`, `e113a1a0`), `Codes/Arduino`, `dump/BallZ2015` et `bckup/Unity Projects/BallZ18`. Fichiers accessibles *.ino, *.pde, SerialComm.* et ArduinoComm.* hors bibliothèques. Le seul résultat parmi les scripts et en-têtes examinés est le lecteur Unity. Dans `Codes/Arduino/UnityComm/UnityComm.ino` (SHA-256 `155b29bdd3147ee3d7fde71b07939b6ae49ef988fd616edc4fd6cba330fa6c6d`), le cas 128 imprime HELLO FROM ARDUINO. Le cas 129 utilise une variable dont la déclaration est commentée. Aucun firmware COMOK correspondant n’est établi par cette recherche.

Le parcours `device-replay` vérifie les deux lecteurs, l’échange de fichier, la programmation depuis CubX, le registre à minuit, l’édition et la réouverture Studio. La réception physique exige toujours une carte identifiée, un programme associé et des mesures indépendantes.
