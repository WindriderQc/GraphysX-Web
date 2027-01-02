# CubX / Atmel: the recovered welcome composition

Open **Archives → CubZ → Explorer aussi l’accueil Atmel**, or
`?app=cubx&view=atmel`. The existing CubZ menu remains the default; this is the distinct
later CubXActor family, not a replacement or another renderer.

Choose any of eight cubes, watch the native rotation and opening, close it and return.
The first cube already occupies the opening corner. Waiting rotates the whole connected
machine. Selecting during waiting first aligns from the actual current pose.
Four views expose the menu, complete welcome, original Atmel panel and spatial notebook. The panel edits
four source-font time displays, with undo/redo through ordinary world commands. Its two
indicators are local previews. **Emporter cette scène dans le Studio** freezes the visible
pose, keeping hidden source actors and user edits for normal save, reopen and JSON export.

## Ciel et eau de l’accueil

Dans **L’accueil complet**, **Minuit** et **Midi** figent la scène pour
comparer les deux ciels. **Cycle · 43,2 s** reprend l’animation et
**Figer le ciel** la suspend. Le cycle utilise le temps de simulation.
Les chiffres de l’horloge locale et les horaires Atmel restent indépendants.
Avec la préférence de mouvement réduit, le cycle démarre sur demande.

Dans `AtmelCubx/AtmelCubx`, `Global.cpp` active le chargement et le rendu
de l’atmosphère. `Clock.h` définit 86 400 000 ms par journée. `Clock.cpp`
part de zéro et multiplie le temps écoulé par 2 000. Une journée dure donc
43,2 secondes, avec midi à 21,6 s. `Atmosphere.cpp` dessine Clear Night puis
Lost Valley, avec une opacité de jour plafonnée à 1. Le soleil suit un
cercle de rayon 1 000 décalé de 200 en hauteur. La scène Web utilise les
[faces déjà vérifiées](SELECTORS_REVIVAL.md), le soleil original et le
cycle du Studio. Le moteur Web change de ciel près de l’horizon et fait
varier la luminosité en continu. Le mélange des textures, la direction
du soleil et la lumière de remplissage restent des adaptations.

`Area.cpp` appelle les passes de réflexion et de réfraction puis le rendu
de l’eau dans CUBX_MODE. `CLWater` dans `Atmosphere.cpp` place la surface
à Y=85, sur ±2 048 en X et Z. Avec l’échelle 0,03 de CubX, la hauteur
est 2,55 et le côté 122,88. Le profil d’eau du Garage réutilise le DUDV
du même DDS, avec 16 répétitions par axe et une vitesse de 0,5. Le mélange
optique, la coupure des reflets et la résolution sont adaptés. L’eau
fait partie du groupe de l’accueil. Le Studio conserve la surface et
transfère la phase du ciel au moment de la copie.
Dans l’inspecteur complet, **Sky** affiche la durée du cycle. Choisir un
ciel fixe remplace le cycle en une commande. Annuler rétablit les deux ciels.

## Du soleil à FlightX

Dans **L’accueil complet**, clique sur le soleil ou sur **Soleil · FlightX** pour piloter le biplan
dans le Studio. Le branchement `pSoleil → FLIGHTX_MODE` vient d’`Area.cpp`.
Le vol démarre avec la [caméra de poursuite Atmel](FLIGHTX_REVIVAL.md)
et les repères de visite masqués. Le ciel reprend la phase de CubX.
Dans FLIGHTX_MODE, `Area.cpp` actualise l’atmosphère et commente
l’appel à l’eau. Les entraînements restent accessibles
depuis **Archives → FlightX**.

## Les quatre afficheurs 3D

Dans **Le panneau Atmel**, clique sur un horaire dans la scène ou sur
**Régler en 3D**. Les flèches déplacent le curseur vert d’un chiffre
à la fois. **+** et **−** modifient le chiffre sélectionné. Le bouton
de validation referme le réglage et revient à la vue du panneau.
Le réglage isole l’horaire actif et renforce le bleu des flèches sur
le ciel nocturne. Les autres éléments retrouvent leur visibilité ensuite.
Les 18 sommets de `Fleche.TVM` ont des normales nulles. Le moteur
recalcule les normales à partir des faces pour les flèches de l’horloge.
Les mêmes commandes sont accessibles au clavier et au toucher dans
la carte. Les changements sont immédiats. Le Studio conserve les
chiffres, les modèles, la position du curseur et la visibilité des commandes.

`ClockDisplay.cpp` construit les contrôles des quatre afficheurs avec
`Fleche.tvm`, `Plus.tvm`, `NumSelect.tvm` et `Accept.tvm`. Le signe
moins est une boîte de 80 × 15 × 10. La zone de sélection transparente
mesure 300 × 125 × 10. La flèche droite duplique la gauche et tourne
de 180° de plus. Le curseur suit les quatre décalages 0, 55, 165, 220.
Le bouton de validation utilise les deux surfaces de son TVM avec
`ClosedIcon.bmp` et `gold_01.jpg`. Les autres commandes reprennent
les couleurs imposées par le C++.

`CubXScene.cpp` gère la sélection et la validation des quatre horaires.
Seul `LightTimeOn` possède les quatre actions de déplacement et de
modification dans les copies AtmelCubx, AtmelCubx 1 et AtmelCubxCar.
Le Web étend ces actions aux quatre horaires et conserve les libellés
gravés du panneau. Le C++ boucle de 0 à 9. Le Web boucle dans les
chiffres compatibles avec une heure valide, pour garder les horaires
et la simulation RTC cohérents. Le cadrage reprend la direction de
la caméra C++ avec un centrage adapté à l’espace visible.

## SYSTEM et bloc-notes

Dans **L’accueil complet**, clique sur le cube SYSTEM ou sur **Déclencher
l’explosion**. L’effet part du soleil. Un nouveau clic relance les trois
émetteurs ensemble. Le bouton **Bloc-notes** cadre les plaques et le cube
en marbre. Un clic sur le cube ou sur **Ajouter une plaque** révèle le
prochain emplacement. Le Studio conserve l’ordre, la visibilité des
plaques et les réglages des émetteurs. Une scène enregistrée avec l’effet
activé rejoue son émission à la reprise de la simulation.

- `Area.cpp` appelle `clEffect->Start()` sur SYSTEM. `CubXScene.cpp` place
  `Explosion1.tvp` en (0, 500, 0). `Effect.cpp` appelle `ResetAll()` à
  chaque départ. Les deux copies de la ressource compilée sont identiques.
  Les trois émetteurs de la bibliothèque TV3D produisent 10, 64 et 8
  particules avec Glow2 et smokey. Le Web applique le facteur 0,03 à la
  scène entière et change la graine pour réinitialiser les réserves.
- `Area.cpp` dessine `clNotesManager` en mode CUBX et appelle `AddNote()`
  sur le bouton. `NotesManager.cpp` et `BlocNote.cpp` placent 50 plaques de
  50 × 50 × 10 en cinq colonnes espacées de 75, avec dix rangs espacés
  de 20. Le bouton de côté 30 est à (0, −250, 0). La vue Web isole le
  bloc pour dégager le bouton sous le terrain. Les interactions v2
  conservent la progression dans le document.
- `NoteMgrGUI.cpp` référence `NoteMgrGUIRoot/NoteWnd` et `QuitBtn`.
  Le callback retourne vrai. Le fichier de disposition et les opérations
  de texte restent à établir.

```powershell
node scripts/audit-atmel-welcome.mjs --archive=C:/Users/Yanik/codes/GraphysX
node --test test/cubx-atmel.test.mjs test/native-particles.test.mjs
node scripts/verify.mjs --wait --checks=cubx-atmel,archive-worlds,cubx-workshop
```

## CubX actor and lettering workshop

Open **Archives → CubZ → Atelier CubX** or `?app=cubx&view=atelier`.
The same workshop is linked from the Atmel welcome. Select an actor, play it
once or step through individual frames. Send a looping copy, the visible pose
or lettering alone to Studio. Each choice produces an ordinary v2 document.
The preview clock and camera are local to the workshop. A loop starts at
frame zero in Studio. A still samples local transforms and keeps the original
hierarchy, so a hinge and its children can still be edited together.

### Actor families

All 16 files come from `Yanik C++ BCKUP/Media/CubXActor`. The existing
`src/content/cubx-atmel-sources.json` pins the bytes. The existing generated
bundle keeps the raw TVA frames, pivots and geometry. The workshop reads
one actor at a time, applying the CubZ MANI passive quaternion conversion,
one Z reflection and the 0.03 scene scale. Source ranges are inclusive.

| Family | Nodes / meshes per file | Frames at 30 fps | Evidence |
| --- | --- | --- | --- |
| CubXGet2–8 | 29 / 23 | 0–100 | CubX.cpp:61–69 constructs the seven Get filenames |
| CubXOpen | 28 / 23 | 0–100 | CubX.cpp:54 opens this file |
| CubXRot1–7 | 22 / 20 | 0–20 for 1 and 3, 0–30 for the others | Separate study rigs |
| CubeOpensolo | 8 / 4 | 0–50 | Isolated opening study |

At archive revision `f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`, the C++
variable named CubXRotActor loads **Get**. The same path occurs in the
AtmelCubx, AtmelCubx 1 and AtmelCubxCar backup controllers. A tracked
C++/header/C# search for CubXRot followed by a number or format marker
and for CubeOpensolo found no launch binding. These studies are selectable
in the workshop only. Their materials, framing and looping option are Web
presentation choices. They do not supply CubZ's missing internal buttons.

### Lettering

`AtmelCubx/AtmelCubx/CubXScene.cpp:15–16,399–431,433–606` loads the
36 TVMs, rotates X by −90° and defines WriteString. The twenty clock digits
remain part of the original welcome. No active WriteString call was found
in that host. The interactive composer is a Web use of the recovered helper.

`scripts/vendor-cubx-workshop.mjs --archive=PATH --check` verifies every
letter and number against both `Yanik C++ BCKUP/Media/Alphabet` and
`Archive/bckup/BallZ2015.bckup/Media/Alphabet`. The two sets are byte-identical.
The script checks the shipped archive-glyph indices and every coordinate after
pivot recovery (error below 0.002 source units). Only widths, fit spans, source
centers and pins are added in `src/content/cubx-font.json`. Saved scenes
reuse the published model IDs. No asset URL changes are required.

WriteString uses 50 slots. Both cases map to capital letters. Unsupported
characters advance an empty slot. The point is a radius-10 sphere lowered
20 source units. The Studio primitive controls radial tessellation. The
**Pivots et pas d’origine** option restores the raw offsets and 55-unit
advance within a centered line. Several letter origins lie well outside their
geometry. The default layout centers each glyph and widens cells for broad
letters. The composer uses zero Y rotation, a chosen color, and a uniform
presentation scale. Placement below an actor is a Web composition.

Run `test/cubx-workshop.test.mjs` and the locked `cubx-workshop` journey
for source poses, animated and static handoff, lettering, history, narrow
layouts, foreign scene protection and Studio playback.

## Idle camera

In AtmelCubx/AtmelCubx, Global.cpp:21 starts disabled. TV3DCEGUI.cpp:69–114
and 242–261 enable the function and choose 1, 2, 5, 10, 15 or 30 seconds.
Simulation.cpp:52–68 supplies the CubX mesh in CUBX_MODE. Screensaver.cpp:20–80
starts after a strict threshold (initially 10000 ms), stops on mouse movement
and calls RotateAroundMesh(mesh, true, 5, 1000, 500). CTVCamera.h names the
additive angle, distance and relative altitude. No TVA player is called here.

In the idle cube menu, **Économiseur → Vue fixe** uses the measured TV3D pose.
With the closed mesh at (−400, 500, 0), the engine reports (596.1947, 1000,
87.15574) and looks at the pivot. All 72 calls at each of two render rates
return this same pose. The Web uses the 0.03 scale, reflects Z and shifts
the eye and target together to clear the card. **Balade** keeps the optional
5°/s Web tour. Pointer motion, touch, wheel or key wakes either view.
Both preferences stay outside the saved scene, independent of machine rotation.

Additional read-only source pins at the archive revision below (SHA-256)

- `AtmelCubx/AtmelCubx/Area.cpp` `f28950e4c191ab9f1524e535c4a7721151cad9ab46e4144664d12ceb203d34ff`
- `AtmelCubx/AtmelCubx/Global.cpp` `abac2e86bacfce3de0a338d786a234541b814f7d4833af590dcdd8a6d77025e4`
- `AtmelCubx/AtmelCubx/Simulation.cpp` `342a7f19c02837f310bcaf02c97cb9ffc60a6c5f59ebd4beb6f597fc01ceddaa`
- `AtmelCubx/AtmelCubx/Screensaver.cpp` `032c192b0a4191e5ab0a39cd28521d744f4f6bfb6ebe6355757c051803a542c8`
- `AtmelCubx/AtmelCubx/TV3DCEGUI.cpp` `854c43b7c6005eb716cbed80bd76d17dcba1a2153669da98867f1a87481c532c`
- `Archive/GNet/Deps/Include/TV3D65/CTVCamera.h` `7c06d3a4a2906faecc4457c9e8dd347bb4b29f92378df6e603468a28904e4106`

## Source custody and reproducibility

The original `GraphysX` directory is read-only input and remains necessary. This recovery
does not authorize deleting it. `src/content/cubx-atmel-sources.json` pins 54 welcome files and four additional clock files by
path, size and SHA-256 at archive revision `f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`.
Those are file pins, not a count of restored scenes.
The C++ closed-mesh path names the absent `Media/CubX/` location; the actual retained
`CubXActor/CubXMesh.tvm` is resolved explicitly from its matching actor family.

```powershell
node scripts/vendor-cubx-atmel.mjs
node scripts/build-asset-catalog.mjs
node scripts/vendor-cubx-atmel.mjs --check
```

The generator verifies all input pins before writing only into this product. `--check`
rebuilds expected values in memory and checks committed outputs without writing them.
Use `--archive=C:/path/to/GraphysX` when the archive is elsewhere. No old executable,
serial port, device, private host or native engine is opened.

| Evidence | Recovery |
| --- | --- |
| `Yanik C++ BCKUP/Media/CubXActor/CubXMesh.tvm` | Closed mesh: 2,264 vertices / 2,750 triangles, with its own native origin |
| `CubXBtn1.tvm` … `CubXBtn8.tvm` | Eight original 24-vertex selection volumes; hidden geometry is picked explicitly only while this closed rig is active |
| `CubXGet2.tva` … `CubXGet8.tva` | Seven independent complete actors, 29 nodes / 23 meshes each, native 0–100 frames at 30 fps |
| `CubXOpen.tva` | Complete opening actor, 28 nodes / 23 meshes, all changing keys and terminal hold retained |
| `CubXRot1..7.tva`, `CubeOpensolo.tva` | Eight studies playable individually in the workshop, separate from the eight menu actors |
| `AtmelCubx/AtmelCubx/CubX.cpp`, `CubXScene.cpp` and companion classes | Controller evidence, placements, size semantics, texture overrides, source glyph offsets and terrain parameters |
| `Media/Models/Earth.TVM`, `Sphere.tvm`, `Box.tvm`, `fleche.TVM`, `MenuDomo.TVM` | Earth/grid, System/Tools cubes, arrow, gold indicators and detailed original panel; MenuDomo has 14,422 vertices / 28,524 triangles |
| `Media/Alphabet/0.tvm` … `9.tvm` | All ten original numeric glyphs, used directly in twenty editable digit meshes and also discoverable as Studio models |
| Eight original model textures | Byte-identical copies, including Earth grid with a black color key, gold, marble, grass and the clock confirmation icon |
| `textures n else/Heightmaps/heightmapSplit.jpg` | Original red-channel height samples resampled to a 64-segment v2 terrain |

There are 18 palette model entries, including texture variants of the same Box/Sphere
geometry. They are reusable models within one recovered composition. Source actors and
click volumes retain raw native coordinates; published model geometry reflects Z once.
Model files deliberately omit fitting bounds so independent recentering cannot break the
original composition. The CubX constructor's size argument is unused by its actor loader;
the host places that machine at `[-400,500,0]` at native scale one. The shared scene scale
is 0.03. Other objects retain their own `CL3DObject::SetScale` values.

The existing counted TVM reader now recognizes the older 416-byte `MGRP` material records.
Their opaque contents are retained by hash, while the original host's texture override is
applied to counted geometry. The vehicle wrapper still accepts only its established
`MGR3`/`MGR4` layouts. Normals, UVs, geometric bounds and group/index checks remain intact.

## Repaired and adapted boundaries

- The native controller indexes seven Get actors with eight selections. Endpoint geometry
  establishes direct choice 1 and `GetN` for choice N, repairing the shifted/uninitialized
  source lookup. Passive quaternion conversion is shared with CubZ, including cylinders.
- Closing reverses the same tracks; the old host leaves closing/return states unfinished.
  Initial visibility and held reverse/alignment poses remain coherent even when paused
  before the next simulation frame. Skip lands one fixed step beyond the terminal key.
- Waiting follows `CubX.cpp` and `Animation.cpp` at 20 degrees per second
  on each axis. The common assembly uses a sampled 18-second track with
  two-degree intervals and quaternion interpolation. The degree-mode
  `TVQuaternionRotationYawPitchRoll` measurements from `common/TV3D65.dll`
  are checked after reflecting Z. Compile `scripts/probe-flightx-tv3d.cs`
  as x86 beside a scratch copy of the DLL and pass `atmel` to reproduce them.
  The idle view uses the [camera measurements](../test/fixtures/revival/tv3d-camera.json)
  and the [x86 probe](../scripts/probe-archive-host.cs) shared with the sky selector.
- Camera, responsive framing, lighting, panel readability lift and materials are adapters.
  Source origins and source geometry remain unchanged. The heightmap's SDK default vertical
  scale, terrain interpolation and solver parity are not certified.
- In `AtmelCubx/AtmelCubx`, `Area.cpp` (CUBX_MODE) calls
  `CubXScene.cpp:184–193` (`Refresh3DClock`, GetLocalTime, four HHMM digits).
  The mounted welcome follows local minutes independently of paused actor animation.
  Undo and redo freeze the clock so a minute tick cannot clear redo history.
  Resume with **Heure locale** or try another time. Studio gets a snapshot
  of the glyphs and indicator slots. The two light schedule
  placements are matched to MenuDomo's engraved OFF/ON labels, which disagree with the C++
  variable names. Fan schedules retain the original order.
- The panel's temperature lettering is source geometry, without an attached sensor or
  fabricated temperature reading. Indicator toggles change native model material slots;
  the optional Web schedule uses daily [start, stop) intervals, including midnight
  crossings. Equal times are inactive. A manual override exits automatic mode.
  The four stAlarm writes in CubXScene.cpp:330/372/381/390 are commented out.
  This preview has no device transport or firmware timing claim.
- TOOLS opens the [CarX launch](IMPREZA_REVIVAL.md#carx-racinx-et-le-dépôt) from the full welcome. The browser button follows the Atmel callback to the four-car scene. The eight
  CubXActor outer selection meshes do **not** recover the separate CubZ paths
  `Media/CubXBtn/Btn1..32.tvm` / `BtnExit.tvm`, which are still not found. Earlier archive
  listing evidence is recorded in [CUBZ_MENU.md](CUBZ_MENU.md).

All entities, keyframes, edits, simulation and snapshots use the existing v2 world API
and shared frame loop. A replacement world arriving during loading cancels this mount.
After loading, foreign documents are preserved on Studio handoff and destructive controls
are disabled. A replacement world cancels the old view's camera move synchronously; its own
new camera and movement survive subsequent resize/media events. Optional scene-store
configuration is retained by Studio and experience links.
Simple Studio framing waits for native model bounds, excludes hidden source actors and fits
the visible scene in its available viewport, including after a named scene reload.

## Validation

Le panneau donne accès aux huit commandes IO du chargeur de 2003 dans le
laboratoire. La scène garde la position des commandes, leurs images d’origine
et leur état au moment de l’ouverture du Studio. [Commandes 3D](REVIVAL_DEVICE_LAB.md#commandes-3d-atmel-de-2003)

Le panneau donne maintenant accès au [banc de la carte RTC](https://graphysx.specialblend.ca/?app=device-lab&profile=atmel-rtc&intro=0).
Le laboratoire rejoue le ping, les huit alarmes et le registre de sorties
de la révision retrouvée dans `Test.rar`. [Source et trames](REVIVAL_DEVICE_LAB.md#carte-rtc-retrouvée)

`test/cubx-atmel.test.mjs` checks source pins/shipping, bind matrices, all native rigid
rotations and corner mapping, fixed hinges and outward petals, visibility at switches,
reverse cycles, waiting alignment, editable glyph preservation and JSON pose semantics.
`test/impreza-source.test.mjs` covers counted MGRP support without widening vehicle inputs.
`scripts/smoke-cubx-atmel.mjs` drives the actual browser through eight cycles, real native
picking, paused reverse/alignment poses, four protected layouts, clock editing/undo/redo,
material-slot indicators, named Studio save/reload and foreign-world loading/return fences.

```powershell
npm run verify -- --wait --checks=cubx-atmel,cubz-menu,studio-simple,my-creations,product-assets,asset-guard
npm run verify -- --wait
```

Run heavy checks under the machine-wide lock. Inspect the PNGs in `output/verify/` and
`cubx-atmel-result.json`; hosted CI only qualifies Node/static contracts. Local build,
public revision, deployed asset checks and public browser reception remain distinct proofs.

Local continuation qualification (2026-11-21) covers all 137 default checks across the full
907fd7e run and bounded follow-ups. The original batch retains its exit 1: 135 passes and
two failures. BallZ's census now selects its original 36-character family while allowing
the ten additional Atmel digits. A no-mission reload probe reproduced 28→29→29→29 GPU
textures, so lifecycle snapshots now wait for two stable completed-frame samples; exact
resource, history and document comparisons remain unchanged. The native/BallZ eight-check
gate passes on 19738cb, and the canonical shared-session gate passes all four checks,
including its 133 browser assertions, on e56fb89. The three optional GPU receptions remain
unrun. This is composite per-revision coverage, not a claim that the original full batch
was green. Local receipts and the complete build comparison are retained under
`output/archive-continuation/`; final CI and public reception are separate delivery proof.

## Des afficheurs au banc RTC

Dans **Régler les afficheurs**, **Rejouer ces horaires sur la carte simulée** prépare un programme local que l’on peut modifier puis exécuter. Le lien transmet uniquement les cinq heures affichées dans son fragment. Il laisse l’aperçu local et l’historique d’édition indépendants du registre de la carte.

Dans `AtmelCubx/AtmelCubx/CubXScene.cpp` de GraphysX `f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`, les affectations à `stAtmelIO[0].stAlarm` (lumière, lignes 330 et 372) et `[1]` (ventilateur, 381 et 390) **sont commentées**. Le transfert est un ajout Web inspiré de ces indices. [Empreinte du C++](../scripts/fixtures/device-lab/sources.json).

Le programme interroge la carte avec P, désactive l’alarme initiale avant de régler S, puis envoie deux C. Deux heures égales désactivent le créneau. Dans `Test.rar`, `Test/Main.c` initialise réellement P1 à 1. `vSetAlarm` et `vCheckAlarm` commandent les bits actifs bas au passage des minutes de début puis de fin. Programmer au milieu d’une plage ne force donc pas son état. L’agenda des huit sorties présente les prochaines 24 h et groupe les changements simultanés. Un saut traverse chaque minute, y compris minuit. [Sources des deux variantes](../src/content/atmel-rtc-source.json). Les commandes directes de l’autre firmware restent distinctes.
