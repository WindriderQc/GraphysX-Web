# CubZ: 32 internal keys and the shared exit

Open `?app=cubx`. Eight source-numbered menus now contain four individually
identified, bevelled 3D keys each. Their face markings 1–4 match the accessible
buttons in the control card. Two keys sit flush on each lateral petal's inner face.
The return key on the upper petal carries the recovered Atmel arrow, closes the
petals and returns along the same rotation. It is hidden in menu 0, during movement and in
the waiting animation; only the active menu's four keys can be picked.

## Evidence and limits

The read-only input is `GraphysX/Yanik C++ BCKUP/CubZ (2).cpp`, SHA-256
`1337ae604176b7b31e664f74b9eb02f926dc1da9f018e9a6d6bc618288ca28f6`:

- Lines 65–74 place the keys at a common native position 200 units below the
  exit and turn the imported meshes −90° about Y. The missing model origins
  leave the final visible placement open. The current buttons follow the source
  panels through the opening motion.
- The same lines load `Media/CubXBtn/Btn1.tvm` through `Btn32.tvm`, plus `BtnExit.tvm`.
- Lines 241–254 register button `j*4+i+1` in menu `j+1`, then the exit as
  `ALLMENU_EXCEPT_MAIN`.
- The matching later `MenuManager.cpp` variant is SHA-256
  `cdd3817a9a7ede9ebf40a2bacf8e4c4e4f20c78a22439d8eefa70e2b026d0d5c`.
  Its `CreateBouton` assigns mesh, level and position, but not the `Action` field.
  No direct `stBtn3D[...].Action = ...` assignment was found in the 2,118 unpacked
  C++/C#/header files inspected. This is evidence about retained code, not proof
  that no other historical version ever implemented the destinations.

The 2026-11-21 audit enumerated 14,423 non-Git files, 134 compressed containers
and five nested containers. It found no exact `Btn1..32`/`BtnExit` model names.
Two third-party model ZIPs (`tkb003ds.zip`, `tog003ds.zip`) have header errors;
their partial listings are retained. Nested model-pack ZIPs have CRC warnings,
which remain recorded rather than being treated as verified originals.
`CubXScene.rar` contains eight **outer** `CubXBtn` models and the distinct
Get/Open actor family already restored in [CubX/Atmel](CUBX_ATMEL.md).
They are not the missing 32 internal models. Negative search results do not
establish permanent loss. Keep the original archive.
The December 10 read-only follow-up examined both historical repositories'
27 reachable revisions. All 131 distinct tracked container blobs match files
in the current archive search, and no tracked path matches the internal-key
names. The extra loose and container name matches are the eight outer
`CubXBtn` models. Five nested ZIP CRC failures remain recorded.
[Search scope and results](REVIVAL_STATUS.md#clôture-du-recensement-du-10-décembre-2026).

The December 11 pass checked the two historical Git repositories' reflogs and
unreachable trees, matching archive copies in the Datalake and the alternate
native menu sources. The two relevant RAR files matched their previously
indexed copies by SHA-256. The historical source establishes the shared exit
level and the four-key grouping. The internal-key geometry still lacks a
confirmed source. The surviving code needs to establish each action of interest.
[December 11 archive audit](REVIVAL_STATUS.md#dernière-passe-sur-les-médias-du-11-décembre-2026).

The December 13 inspection read the object and animation chunks of both
`CubX.3DS` copies. Each contains `Cyl` and `Box`, with SHA-256
`52a077a88d91cd42050cb3697163461088f3ac3b866f596ee83a02fd011041bc`.
`ConfigBtn.X` has a commented-out load and registration in
`TV3DMoteur.cpp`. The internal button meshes still need a source binding.
[December 13 archive notes](REVIVAL_STATUS.md#variantes-darchives-du-13-décembre-2026)

Reproduce without changing or running anything in the archive:

```powershell
node scripts/audit-cubz-buttons.mjs --archive=C:/Users/Yanik/codes/GraphysX --output=output/cubz-buttons/source-audit.json
```

Requires 7-Zip (`--sevenzip=<path>` overrides it). Only nested containers are
extracted, into the audit output directory under content-hash filenames. The
report retains container hashes, listing errors, native controller/manager hashes
and search scope. Original files are never repaired, overwritten or extracted over.

## Recovered return arrow

The Atmel host in `Yanik C++ BCKUP/TV3DMoteur.cpp` has SHA-256
`dd0195b9f11c8fee4b0e5a0110b917cbfcfc75ebbfbd4414df8f134873b3606f`.
Lines 409–417 load `media/fleche.tvm` as `pFleche` and apply marble.
Line 639 registers it with `ALLMENU`. Lines 706–710 handle its mesh click
by setting the active menu to 0 and hiding the time displays. The earlier
`AtmelCubx63_2003.rar` contains `Fleche.3ds` and an equivalent
level-0 transition in its own `TV3DMoteur.cpp`.

The TVM in `cpp/Release/Media`, the copy in `BallZ 2011/Release/Media`
and the copy in `Media/Models` all have SHA-256
`4cfb3954c5f088199b2f052907c128425f5419c0de02e8fa4a8ea32f59d1279a`.
The StockRoom copy has a different hash. CubZ uses the existing
`archive-cubx-atmel-arrow` asset from the matching TVM. Its 18 vertices and
eight triangles are mounted on the reconstructed upper-panel plate with a
local scale, rotation and material tint. The working return follows CubZ's
reverse TVA sequence. The plate and its mount adapt the Atmel arrow for
CubZ. A direct link to the separate `BtnExit.tvm` remains unestablished.

The follow-up read the counted object-name chunks in all nine 3ds Max `Scene`
streams in `CubXScene.rar`. `CubXBtns.max` has 31 named nodes, including
`Btn1`–`Btn8` alongside the eight outer `CubXBtn` exports in the same RAR.
`CubXOpen.max` and `CubXGet2.max` through `CubXGet8.max` have 23–24 named
nodes each and carry no button names. These authoring scenes provide evidence
for the eight outer selections.

A loose-file name scan and ASCII/UTF-16 search of 745 executable and debug
file paths covered the local archive, historical repository, Datalake code
copy and StockRoom. The archive audit indexed 132 readable container listings
and five nested containers, with the two partial listings and five CRC
warnings retained. These searches yielded no retained `Btn1.tvm`–`Btn32.tvm`
or `BtnExit.tvm` and no internal-key action assignments.

## Registration and click evidence checked on December 14

Five copies of Atmel's `CubX.cpp`, including the separate Datalake checkout,
contain the same `SetCubXMenuButtons` body inside a block comment. The active
registration is in `CubZ (2).cpp`. That file includes `CubZ.h`, while the
button members live in the separately archived `CubZ (2).h`. The matching
manager copies the mesh, level and position in `CreateBouton`. The `Action`
member is declared in its header and has no assignment in that registration.
`CLCubZ::Close` starts the reverse sequence. The surviving source provides
no click binding from `BtnExit.tvm` to that method. The independent Atmel
host binds `fleche.TVM` to level 0.

The original author describes CubZ as a prototype menu with some slots left
unassigned. The 32 slots establish its layout. A historical action is recorded
for a slot when a source establishes its binding.

The additional checkout search covered 8,463 file paths, five binary files
and 1,914 paths from the offline Git index. A separate scan recovered 16
local entry names from the seven damaged or partially listed ZIP copies.
These searches found no matching internal model.

The [button references](../src/content/cubz-button-references.json) pin the
load paths, menu numbering, visibility registration and Atmel return level.
The menu and saved Studio objects use the exact filenames, including
`BtnExit.tvm` on the shared mount. The `Sources des boutons` panel records
the limits of the surviving dispatch code. The vendor command validates the
three pinned C++ files in read-only mode.

```powershell
node scripts/vendor-cubz-button-references.mjs --archive=C:/Users/Yanik/codes/GraphysX --check
```

## Historique Azure vérifié

La consultation authentifiée du 15 décembre 2026 montre une seule branche,
`master`, et aucun tag. Les cinq pointes visibles dans les envois appartiennent
aux neuf commits de la copie locale dont la tête est
`e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d`.

La lecture de ces neuf arbres couvre 1 990 chemins Git distincts. Le contrôle
a porté sur 126 objets Git de modèles ou de compilation, avec une recherche en
ASCII et en UTF-16. L’unique ZIP contient une canette 3DS et sa texture.
L’acteur `StockRoom/CubXScreensaver.tva` porte la même empreinte que
[l’animation déjà intégrée](CUBZ_MENU.md).
Les 32 TVM internes et `BtnExit.tvm` restent sans modèle confirmé dans ce dépôt.

## Current, deliberately reconstructed actions

La recherche dans le contenu des modèles a couvert 2 351 fichiers locaux
en ASCII et en UTF-16. La lecture décompressée de 99 modèles dans les deux
RAR CubX et Atmel a retrouvé `Btn1` à `Btn8` dans `CubXBtns.max`.
Ces noms appartiennent aux huit volumes de sélection extérieurs dont les
TVM sont déjà disponibles dans le même RAR. Les 32 touches internes et
`BtnExit.tvm` gardent leur statut de références à retrouver. Le contrôleur
et son gestionnaire de menu restent les preuves de la répartition en huit
groupes et de la visibilité de la sortie.

Le panneau voisin **CubX Atmel** rend accessibles les huit commandes IO de
2003. Les tailles, positions, bitmaps et envois D/E de ces commandes sont
établis par le chargeur Atmel. [Reprise des commandes IO](REVIVAL_DEVICE_LAB.md#commandes-3d-atmel-de-2003)

La passe du 15 décembre a comparé les nouvelles copies de sauvegarde, 17
conteneurs lisibles et les noms récupérables du ZIP Unity tronqué. Les 33
modèles restent sans correspondance. Les huit cubes sélectionnent bien les
niveaux 1 à 8 dans le code C++, avec quatre clés par niveau. Les actions
spécifiques des clés gardent le statut de références à établir. Le panneau
CubX ouvre le banc fondé sur le firmware de la carte retrouvé séparément.
[Résultats de la passe](REVIVAL_STATUS.md#passe-sur-les-huit-chantiers-du-15-décembre-2026)

The topology and numbering below follow the C++; the themes, artwork, placements
and destinations do **not** claim to be recovered historical meanings.

| Menu | Native button numbers | Current actions, in slot order 1–4 |
| --- | --- | --- |
| 1 · Mécanique | 1–4 | Select the complete actor; diagnostic colors; reframe; editable pose in Studio |
| 2 · Mondes retrouvés | 5–8 | Atmel; Maison/Cuisine; Impreza; FlightX |
| 3 · Créer | 9–12 | This pose in Studio; My Creations; DNA; creation workshop |
| 4 · Jouer et apprendre | 13–16 | Make Ten; KidX/EV3 workshop; DNA/physics; FlightX |
| 5 · Applications | 17–20 | LLMx; DiskX; ecosystem; NetX |
| 6 · Points de vue | 21–24 | Front; back; top; overall view |
| 7 · Dans le mécanisme | 25–28 | Select eight cores; twelve cylinders; twenty-four petals; whole actor |
| 8 · Conserver et comprendre | 29–32 | Open provenance; download current pose JSON; diagnostic colors; save through Studio |

Navigation uses existing product routes. It forwards only an explicitly selected
store, never session/invitation credentials, stale scene parameters or URL fragments.
Local actions are ordinary API selections/material commands or the shared camera.
The 32 keys and common exit are ordinary v2 entities; all retain explicit
`reconstructed-button-model` provenance. Existing native actor payloads are unchanged.

Each lateral menu group is parented to the actual source `Left08`/`Right08`
panel mesh node. The return key is a child of `Top08`. Mount positions come from
the reflected MAMD inner-face bounds, with inverse display scale and 1 mm of
back-face clearance. They inherit the source hinges through ordinary hierarchy,
including in frozen/exported Studio copies. No world-space grid or duplicate
animation follows the panels. The control card mirrors the two columns.

Studio handoff and JSON export freeze the visible pose through the existing helper,
including all keys, hidden menus, user edits and foreign behaviors. Only this
player's exact playback tracks are removed. These keys have application actions
inside CubZ; in a saved Studio copy they are editable scene objects. No external
navigation callback is serialized into a user's document.

Reopening a saved pose in Studio frames the visible authored entities, including
their keys. The environment ground remains an unchanged backdrop; its 50-unit size
does not shrink CubZ's framing. Authored floors and terrain remain subjects. The
existing native-model loading and camera-ownership fences still apply.

## Validation

`test/cubz-buttons.test.mjs` checks disjoint numbering/groups, model bounds and
indices, shared-exit visibility, frozen-pose persistence and safe destination URLs.
`test/cubz-button-mounts.test.mjs` checks contact, inner-face orientation and panel
edges for all 33 keys at every opening/closing frame. The real browser measures
the same panel contact for each menu before clicking its keys.
The existing mechanics tests still compare all rotation frames with the native
bind matrices, rigid connectors and outward opening petals.

`scripts/smoke-cubz-buttons.mjs` clicks all 32 keys in the real renderer, waits for
the actual destination applications, checks selections and downloads, and closes
all eight menus by clicking the loaded native Atmel arrow. `scripts/smoke-cubz-menu.mjs` additionally
covers keyboard/touch, reduced motion, 320/390-pixel layouts, hidden-ancestor
picking and ordinary Studio save/export/reload. Inspect screenshots as well as
receipts. Browser viewport emulation does not certify physical phones or hardware.

`scripts/smoke-cubz-studio-framing.mjs` measures the actual rendered closed,
partly opened and opened poses at four viewports, after both library opening and
cold reload. It checks clear Studio margins, useful subject size, exact saved bytes
and document preservation, plus an explicitly authored floor. Cases use separate
browser contexts because several inline native copies can exhaust localStorage.
