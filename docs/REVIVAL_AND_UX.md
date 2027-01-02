# Revival custody, product collections and discovery

Audit date: 2026-11-11 (America/Toronto). Product base: `b61fe2a`.
Historical archive: `../GraphysX`, revision `f4cf357`.

## BallZ descents

From Archives → Pistes BallZ, pick any of the nine tracks and choose **Jouer**. Start with **Les terrasses** to run the full series. Each [Web route](BALLZ_DESCENTS.md) has its own record. Use Studio during a run to edit a fresh start, or return to the gallery for the original study.

## Scene3D editing and physics inspection

[EditorScreen and GfxNet](SCENE3D_EDITOR.md) share the existing Studio.
Open the orbital workshop from Archives or choose Scene3D in either Studio layout
to append XML, step toward a picked surface and inspect the actual Rapier shapes.

## What the comparison establishes

The historical repository must be retained. It contains native source, project files,
animation evidence, recovery ledgers and an earlier browser application. The product is
not a complete source backup, and a Git worktree is not an independent backup.

The reproducible scan covers all non-generated C++/C# source and Visual Studio project
descriptors in the supplied repository, including GraphysX 2016, GraphysX_1, Scene3D,
Atmel/CubX, ArduinoGUI, GfxNet/GNet and the earlier BallZ/RacinX branches. Newton/SDK code,
build output and dependencies are explicitly excluded. Literal asset references and screen
declarations are discovery candidates; dynamic paths and runtime composition require manual
tracing. A filename match never proves a playable or faithful revival.

| Evidence | Result |
| --- | ---: |
| Native C++/C# files | 1,188 |
| Distinct native contents by SHA-256 | 701 |
| Byte-identical native copies across revisions | 487 |
| Solution/project descriptors | 30 |
| Original converted JSON records | 39 |
| Records retained byte-for-byte | 30 |
| Records with the same parsed data | **39 / 39** |
| Original public files | 433 |
| Public files retained byte-for-byte | 424 |
| Public files retained including insignificant text whitespace changes | 427 |

The three text differences are Arena OBJ/MTL/material newline/trailing-space changes. The other six
files are original NightSky BMP faces: the product uses JPEG faces instead. This is an
adaptation, not an exact original-image backup. Keep the original BMPs in the archive.

The earlier census contains **54 distinct historical screens/scenes**, originally labelled
7 restored and 47 partial. That is its historical assessment, not a current product completion
score. Preserved JSON, a dev-only preview, a model in the asset shelf, a selectable scene and a
fully playable experience are separate states. The Kitchen is a concrete example: its data
survived, while its full scene was no longer a product destination.

The machine-readable [audit](legacy-revival-audit.json) preserves the file groups, aliases,
project paths, hashes, model-reference candidates and conversion matches. Reproduce it with:

```powershell
npm run audit:legacy -- C:\Users\Yanik\codes\GraphysX
```

## Product decisions implemented in this pass

| Destination | Visitor's intent | Behaviour |
| --- | --- | --- |
| Créations | Discover something worth exploring | Curated worlds and named experiences first; scenes open in the Studio, standalone applications keep their own page |
| Jouer | Start a game | BallZ, Ballsy and Cyber Race first; old courses in Archives |
| Studio | Build or inspect freely | Existing complete editor and canonical world API |
| Ateliers | Open a named tool | KidX, Math Lab, LLMx, island and data/network presentations |
| Archives & labo | Explore the earlier work | Opens historical collection directly; experiments have their own tab |

Both catalogues expose Créations / Archives / Laboratoire / Tout. Search is scoped to the
selected collection; favorites and recency can reorder it without promoting a prototype.
Unknown scene/game IDs default to the lab. Editorial promotion is explicit in
`src/content-collections.ts`. This is an editorial distinction, not a claim that current
games have received headset/controller acceptance.

The front door says what a visitor can do before introducing demonstrations. A disabled
free-text field is omitted when there is no provider. Connected Nestor requests retain
the proposal/acceptance flow. LLMx remains a named workshop rather than a second front door.

The discovery ride visits actual CubX, DNA, rigid-body and flock systems on curved rails,
using the existing host focus path and shared frame loop. Dragging or scrolling the viewport
cancels the tour and future camera cues. Reduced motion cuts to each view. The ride never
changes exported scene data. The separate DNA button advances one real generation through
`api.update`; mutated rendered branch geometry is checked in the browser.

## Newly exposed recovery

**Cuisine / Blender.** The complete source-hash-locked FBX is converted offline to the
ordinary v2 model payload: all **76 named mesh parts**, source world transforms, normals,
UVs and material groups. Exact duplicate vertices are welded within `1e-7` world units;
numeric output is rounded to seven decimals. The original centimetre conversion is `0.01`.
The mesh remains available to agents through `api.assets()` and editable through ordinary
model material slots. Source hierarchy is baked into one named-mesh model. The visit uses
adapted lighting and field of view. The original background reference photograph was found
in the Datalake and is available under **Photo de référence** in the Cuisine visit.
[Background image binding](../scripts/fixtures/prototypes/cuisine-reference.json).

**Maison / Blender.** The complete 24-part house is recovered by the same converter.
Maison, Cuisine and the earlier massing study share one catalogue destination. Switching
views is a normal visibility transaction, so it preserves edits rather than recreating
the world. Each composition retains its own source camera; overview views are explicit
inspection adapters. This adds 100 source mesh parts across the two Blender compositions.

```powershell
npm run assets:cuisine
```

The converter accepts the archive path directly as well:

```powershell
node scripts/vendor-archive-cuisine.mjs C:\Users\Yanik\codes\GraphysX
node scripts/vendor-archive-cuisine.mjs C:\Users\Yanik\codes\GraphysX maison
node scripts/vendor-archive-arena.mjs C:\Users\Yanik\codes\GraphysX
node scripts/build-asset-catalog.mjs
```

**Intro Physics / ArduinoGUI.** [The ArduinoGUI welcome](NATIVE_GAMEPLAY_REVIVAL.md#accueil-arduinogui)
restores the two stacks, the Coke texture, the Alien floor, the SkyX panorama and the
four-vertex panel. Use the original captures to launch BallZ, switch to Math with Z
or keep the scene in Studio. The Web port adapts the shader, lighting, mobile framing,
click impulses and physics. The desktop view uses the source camera coordinates.

### Impact

[Impact · La table Alien](https://graphysx.specialblend.ca/?app=impact) is a Web
game derived from the ArduinoGUI welcome (census 7). The historical screen
remains available separately. Both use `buildNativeIntro` for the cylinder
families and Alien maps. No additional media conversion is involved.

The ArduinoGUI checkout in Tech/Repos/GraphysX at
`e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d` supplies these Git blobs.

| Source | Evidence | SHA-256 |
| --- | --- | --- |
| `ArduinoGUI/ArduinoGUI/ScreenSys/IntroScreen.cs` 81–95 | Two calls to `addMeshPhys` per index i = 0…9. Copper at (10, 0.5+i, 10), mass 0.1. Coke at (5, 0.5+0.75i, 7.5), mass 0.05. | `ad6e514615196d5fe60a011ec795c4ad6b2891e89c57623e3de5c5e06b85e3b0` |
| `GraphysX/Mesh.cpp` 122–123 | `CreateCylinder` uses all three scale components. The third gives eight sides. | `e5caa023ec509ceaf7183a0896be124b438bc618d699753c3a1d91b2a678de3b` |
| `GraphysX/PhysGeom.cpp` 111–112 | `NewtonCreateCylinder` receives radius twice and height once. Radius/height pairs are 0.5/0.25 and 0.2/0.5. | `7a52ad88ab02fc61f0b8154508d2f8f662e8e11ab672889ec2d8836e19c204c7` |

The Coke map matches `StockRoom/COKE.jpg` at the same revision byte for byte
(SHA-256 `753ee6c45f64d690d1e0ef0da4a21c3fc67e40691f9b956e1b82c07b74f621a4`).
The other checkout at `f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25` also
contains the two poses in `GraphysX/ArduinoGUI/ArduinoGUI/ScreenSys/IntroScreen.cs`.
Its separate `GraphysX_1/MeshPrimitive.cpp` hardcodes 24 segments. The
ArduinoGUI version above takes precedence here.

`src/impact-scene.ts` keeps both poses on Towers. Banks and Bridge use four
piles of five. The 15 × 14 play area, rails, gaps, colors, fixed camera,
Rapier damping and blue ball are Web choices. Extra damping on the small
Towers cylinders prevents unassisted scoring during the initial drop.
Movement uses force 22, speed cap 6 and a kick impulse of 6 every 1.4 s.
These values serve gameplay and have no measured Newton equivalence.

Each of the 21 subjects can cross the same center-only sensor once, one
unit below the surface. The sixth, tenth or twelfth target crossing wins
within 60, 60 or 75 seconds respectively. A simultaneous player fall loses.
`src/impact-app.ts` uses event times for the result and saves clean wins
per board in local storage. Studio Test uses the authored document and its
timer, with campaign records disabled. `test/impact.test.mjs` checks
scoring and source isolation. `scripts/smoke-impact.mjs` checks all three
idle timeouts and keyboard wins, touch, editing, export, cold replay and
import.

**[Tour arcade](https://graphysx.specialblend.ca/?app=arcade).** The three cups are an original
Web campaign. The seven separate games and the historical Archive Cup remain available.
`src/arcade-tour.ts` maps each cup to an existing variant or a solo winning margin.

| Game | Découverte | Adresse | Maîtrise |
| --- | --- | --- | --- |
| Sillage | Flight 1 | Flight 2 | Flight 3 |
| Décale | Board 1 | Board 5 | Board 10 |
| Impact | Towers | Banks | Bridge |
| Duo | Port, solo | Camp, solo | Village, solo |
| Fronde | Moon | Earth | Trio |
| Courrier du port | Bay | Wreck | Convoy |
| Rebond | Solo win | Win by ≥2 | Win by ≥3 |

Each cup requires all seven results in any order. One qualifying margin can satisfy
multiple cups. Existing valid personal bests are credited. Older Rebond saves
only tracked rally length, including losses, so only new solo wins establish
the margin stored in `graphysx.rebond.solo-margin.v1`. Studio trials cannot
set it. No account or server is required. Progress belongs to the local browser.
`scripts/smoke-arcade-tour.mjs` drives all three cups through normal game controls,
including a browser restart and a Studio handoff.

**Three.js Playground · [Sillage](https://graphysx.specialblend.ca/?app=sillage).**
The SBQC copy under `E:/Media/Datalake/Codes/SBQC/public/Projects/3D Playground`
provides `scene/airplane.js` (`Airplane` loads the GLB at scale 10, then
`update` flies a radius-five circle around [5, 10, 5]) and `scene/world.js`
(`World.skybox` selects asteroids). The separate Playground retains that orbit.
`Media/Airplane.glb` has SHA-256
`2f9a5382e70bdbef5d54024c6846a3a53389b889d73121159fb335352d311388`.
The six JPEG sky faces, the Earth diffuse map, aircraft and 12 source file
hashes are recorded in [the manifest](../public/assets/ports/archive-playground.json).
Check with `scripts/vendor-playground-dominus.mjs --archive=… --check` on an LF checkout.

The flight controls, presentation and rules in `src/sillage-scene.ts` and
`src/sillage-app.ts` are original Web choices. Fit the span to 3.2, yaw 90°
and start at [0, 10, 0] facing −Z. The camera follows without rolling.
The 8/12/16 gates sit 24 units apart. Speeds are 11/14/17 units per second,
multiplied by 1.5 during boost. Every other gate in Tempête moves along X by
1.9 sin(1.8t + i), with t in seconds and i the zero-based index.
The 120 Hz simulation splits a tick at each gate plane. Score the aircraft centre
inside the radius (4/3.6/3.3), with a precision zone at 32%. Award 100 per
pass, 50 for precision, 20 per preceding consecutive pass up to 100, and
100 per second saved at the finish. Three misses end a run. The rings, Earth
and asteroid sky have no solid collisions.

Studio replay sorts saved gates by descending Z. Keep them upright and unscaled
at X ±10, Y 4–16, Z −10 to −600 with at least eight units between planes.
The animated offset follows the edited X. Arbitrary edits may make a route
impossible. Host poses are temporary and Studio trials leave records alone.

**Unity Arena.** All 92 triangles from the original OBJ, its UVs/normals and painted
atlas load through the ordinary model API. Its source camera placement is available;
lighting, handedness/presentation and material translation remain adapters. The original
scene provides no gameplay scripts. The archive visit remains an environment.
Two [ZombieKiller](ZOMBIEKILLER_REVIVAL.md) missions reuse its geometry and atlas
in separate, explicitly Web-authored playable scenes.

[Rebond](https://graphysx.specialblend.ca/?app=rebond) is a separate Web paddle game.
The preserved inputs under `web-prototype/public/assets/arena-archive/` at
`f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25` are `Arena.obj` (SHA-256
`ae582845ac6eab09c65430eed51e866ad40e787cbf4b652de0b4a9dbe620be45`)
and `arena.png` (`b643ebc1b13ba2c04f8d32df35b2874cf3717f7057bcc36cefd2f3c321572245`).
Rebuilding with `scripts/vendor-archive-arena.mjs` into scratch matches
`archive-unity-arena.json` byte for byte. The model uses its original 40-unit span.
The centred Y bounds put the floor at −0.731366 minus the bounds midpoint before lift.
`src/rebond-scene.ts` takes the inner rim radius (19.379) and central column
radius (1.444) from the vertices. It offsets eight planes by the puck radius
(0.72) and approximates the central octagon with its circumscribed circle.

The top view, 120 Hz planar motion, five goals, opponent and paddles are Web choices.
A hit on the front edge redirects the puck by up to 1.06 radians and adds
1.45 units/s up to 32. After ten seconds without a hit or goal a vertical
impulse breaks stalled orbits. The goal lines are at Z ±15. Keep the paddles
at Z ±12, axis aligned, between 1 and 12 units wide and within X ±12.8
including their half width. Edit starting X or width and test again in Studio.
Other scenery is decorative. The court, puck size and goals use fixed dimensions.
`applyHostPoses` animates the paused world and the host restores the original
poses on exit. Only completed solo games update the local longest rally.
`scripts/smoke-rebond.mjs` checks cold replay with J1 at X −4 and export/import.

**Common Room.** The decoded `room.tvm` shell (180 vertices, 250 triangles) uses an inline
`mesh` entity with the original DDS diffuse and normal textures. The visit camera and
lighting are adapted because the mesh record supplies no authored scene composition.
**Salle + ciel** displays both meshes in a single undoable Studio operation.
The 250 room triangles cover four walls and the floor, 50 each. The opening
at the top provides a view of the dome. Its placement is a Web study.
The **Ciel · sky.tvm** button adds the original inward dome as a separate
editable mesh and hides the shell in one undoable operation. The six groups
of 200 triangles use four mid_day.dds bindings, top_pole.dds and bottom_pole.dds.
The source radius is one. The visit uses a scale of 25 and a camera at the
centre of the room. **Zénith** looks up at the top cap. The room and sky
files establish their own geometry and textures. Their original joint host
remains unknown. The original shadow demo loads room2.tvm. Run
`node scripts/audit-world1-gate-hosts.mjs` to compare the two TVM files,
their UV coordinates, indices and groups, and all five DDS byte streams.

**CubX notes.** Fifty source-positioned plates, their source `marble10.jpg` and the add
button form a normal editable world. Adding one plate is a v2 visibility interaction,
including undo/redo. Sequential buttons are a modern adapter; the native text editor,
disk persistence and device integration are not claimed restored.

**CubZ animation study (Laboratoire).** Seven `GlobalCube` rotation ranges and the three `CubeOpen`
quaternion tracks now animate actual 3D hierarchy through a reusable `keyframes` behavior.
Source key times/values and 30 fps ranges are retained; interpolation is normalized slerp,
Z reflection is explicit and return playback reverses the same range. Geometry, inspection
scale and hinge pivots are disclosed adapters. Assembly rotation and opening are separate
studies, retained separately from the complete source-actor menu below. Playback restarts the
selected range; keyframes use the authored world's timeline and restart with that timeline
when a document is reopened, rather than pretending to save a running animation cursor.

**CubZ coupled menu (Archives).** `?app=cubx` restores three complete TVA actors, each
with 44 source meshes, their hierarchy, pivots and position/rotation/scale keys. All eight
choices rotate/open/close/return on one authored v2 timeline; direct choice zero and the
incorrect native reverse index are repaired. Passive TVA quaternion keys are converted
against the independent bind matrices so cylinders stay attached and petals open outward.
Waiting uses the recovered actor's geometry with a disclosed rigid rotation around the
original central pivot; the separate-piece source clip stays preserved. Exact visible-pose
copy into Studio is reachable. The 32 internal keys and common exit are now reconstructed
with eight distinct current menus. Their original topology/numbering is established;
historical artwork and destinations remain unestablished. The broader archive audit,
explicit reconstruction map and search limits are in [CUBZ_BUTTONS.md](CUBZ_BUTTONS.md).
Materials, camera and Web interpolation are adapters. Full provenance and validation:
[CUBZ_MENU.md](CUBZ_MENU.md).

**FlightX inspection flight.** The original TVM airplane (11,168 triangles, 48 surface
groups), six BMPs and three-group pipe replace the earlier substitution. Native origins,
pipe placement and distinct Atmel/2011 scales are reachable through undoable source poses.
The recovered SDK names `MoveRelative` arguments forward/up/right. The model nose advances
along reflected −Z without an added yaw; old saved behaviors retain their +X default.
Space adds down-pitch rather than drag. Keyboard/touch, blur cleanup and chase camera use
the shared clock without persisting held keys. PBR, camera, speed/rates, scale/lift and
visit rings are adapters. Native collision, SDK timing and race layouts remain uncertified.
See [FLIGHTX_REVIVAL.md](FLIGHTX_REVIVAL.md). The source workbench is retained at
`?app=flightx&view=source`. The default `?app=flightx` menu offers free flight, ordered
gates, timed looping and three laps using these native assets, with local records and
an edit-preserving Studio handoff. Those courses and their simplified controls are
explicitly current adaptations; see [FLIGHTX_MODES.md](FLIGHTX_MODES.md).

Motion behavior configuration and key buffers pass the same bounded validator in the
runtime and the storage service; agents discover them in the published vocabulary. These
destinations extend the single v2 product and do not reactivate the old browser renderer.

## Remaining archaeology with concrete owners

The [current recovery tracker](REVIVAL_STATUS.md) reconciles this historical audit with
the product. Playground and Dominus now have editable v2 ports; Dominus includes two
newly decoded binary-X models that the older gallery snapshot marked unsupported.
Source presence, porting, browser qualification and deployment remain separate evidence.

### ObjectLibrary memory game

[Duo](https://graphysx.specialblend.ca/?app=duo) uses 18 Dominus entries
from census 45. The collection is a grid of objects. The two-player game,
deals, angles, card backs, names, record keeping and hints about turns
are Web designs. The 61 original records stay in the library.

At GraphysX `f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`, the document
`Archive/bckup/BallZ2015.bckup/Media/ObjectLibrary.xml` has SHA-256
`4bf51e84f92084e8be2b91214391bfa8839b29bceb4c942187dd73b2b04af432`.
The [source manifest](../public/assets/ports/archive-dominus.json) gives
the original X path, SHA-256, material counts and texture digests for
each selected ID. The [placement table](../src/content/object-library-placements.json)
connects the lowercased XML names to this inventory.

| Board | Dominus model IDs |
| --- | --- |
| Au port | port_lighthouse, port_market, port_sunkship, port_windmill |
| Au camp | camp1_tent1, tree_green04, port_cottage1, port_fishhouse, port_weathervain, tree_dead02 |
| Au village | port_inn01, port_crateshed, camp1_tent2, port_hut, port_house01, port_shipyard, port_const1, port_pub1 |

`src/duo-scene.ts` uses the registered assets and the gallery color key
for cutouts. It places two copies per model on a four-unit XY grid.
Each uses a 2.38-unit fit and 22° pitch. The second yaw adds 67° to the
first. The exported document contains the layout and local duel tags.
`src/duo-app.ts` projects controls over the live models. A match compares
resolved model URLs independently of labels. The second player takes
over after a 1.4-second miss. The Studio starts a new round with the saved
arrangement and keeps the game record separate.

`test/duo.test.mjs` checks every binding, stored layout, tie and handoff.
`scripts/smoke-duo.mjs` exercises the game through the shelf, including
keyboard, touch, solo records, duel, edited saves, restart and import.

### Common Room push puzzles

[Décale](https://graphysx.specialblend.ca/?app=decale) reuses the open
room from census 49. The original archive visit and its sky options remain
separate. No recovered host links this room to a puzzle game.

At GraphysX `f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`, the inputs under
`common/` have these SHA-256 digests.

| File | SHA-256 |
| --- | --- |
| room.tvm | `7f929eeb285b8dce89e95cf8cf46a327ab7a02a0e730b620fa40120fa8cdc8f2` |
| tv3dlogo_d.dds | `2bda6c0ac362a747a88475d3011016bb16934de002d8c705a7c3f16fcab656c7` |
| tv3dlogo_n.dds | `7143b7b3846c2736e6c845e343beb8d7de8a6b225029f2b1331ca73cc4781275` |

Both DDS maps match the same files in `web-prototype/public/assets/textures/common`
and the shipped texture registry byte for byte. The diffuse map also matches
`StockRoom/tv3dlogo_d.dds` at mirror `e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d`.

`buildCommonRoom` retains the decoded 180 vertices and 250 triangles from
`src/content/common-scenes.json`, including the handedness and DDS UV adapters.
The TV3D measurement in `scripts/fixtures/world1-suzanne-room.json` confirms
the local bounds. The 50 floor triangles lie at Y = 0 with edges at
±12.5, ±7.5 and ±2.5 along X and Z. The five centers on each axis are
−10, −5, 0, 5 and 10. Rows advance toward +Z.

`src/decale-scene.ts` adds the tint, grid, lights, robot, cargo, targets
and barriers. These are ordinary editable v2 entities. The ten layouts,
single-crate pushes, undo, per-board local records and shortest-path hints
are Web designs. `src/decale-puzzle.ts` searches by step count and treats
crates as interchangeable. Hints stop after 65,000 explored states on large
edits. The game snaps group origins to their nearest cells for play.
The Studio uses the tagged groups from the saved scene without campaign
record writes. Unrelated decorations have no collision role.

`test/decale.test.mjs` checks floor geometry, saved definitions and minimum
lengths. `scripts/smoke-decale.mjs` plays ten wins and checks a moved
target and an extra decoration across export, browser restart and import.

### Voie Lactée gravity shots

[Fronde](https://graphysx.specialblend.ca/?app=fronde) is a Web game
derived from census 48. The existing five-body scene remains in Archives.

- At GraphysX `f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`,
  `GraphysX_1/Scene.cpp:760-771` (`CLScene::CreateVoieLactee`) supplies the
  radii of Earth (6), clouds (6.1), Moon (2), Mars (12) and Venus (4)
  and the 23° Earth tilt. `Archive/bckup/VoieLactee.cpp:51-55`
  (`CLVoieLactee::Update`) advances Earth and clouds by 0.02° and 0.06°
  per update. We reuse the existing 60 updates/s interpretation in
  `src/archive-milkyway.ts`. The lunar orbit stays in the archive scene.
- The four shipped maps match `web-prototype/public/assets/archives/milky-way`
  and the corresponding `StockRoom/Galaxy` files at GraphysX mirror
  `e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d` byte for byte.
  SHA-256 for each pair follows.

| Web | StockRoom | SHA-256 |
| --- | --- | --- |
| earthgood.jpg | earthgood.jpg | `6b189a5fff6b403628da1d726dc469a378396860467652cd8e150b6a5042d6af` |
| moon.jpg | MoonMap.jpg | `b3cc11fc452cfb88743fdaecf71c1c830bca0cfdbaeb9134f91f063a83aab65b` |
| venus.jpg | VenusMap.JPG | `096477d63cfd2abf7224f06e6e62f4b56829a25ed917227d14763cad02172625` |
| mars.jpg | MarsMap.jpg | `36991f3fd72e79611a09b835ae137394e06a8bfbbf7111e60ae5632fb263bc86` |

The existing cloud alpha conversion uses the 2048 × 1024 luminance
samples from `EarthCloudsLowRes.png`. See
`scripts/fixtures/prototypes/archive-cloud-alpha.json` and
`python scripts/vendor-archive-cloud-alpha.py --check` for custody.

`src/orbital-shot-scene.ts` halves all radii and adds a 72° display rotation,
new lighting, static XZ centers, separate attractors, a unit-mass probe,
ordered center gates and a seven-second limit. The five layouts, strengths,
launch angles, power range, camera, collision and scoring rules are Web
designs. `src/orbital-shot-app.ts` estimates the dotted path with the field
sampler. Only the live steering kick, Rapier steps at 1/60 s and world rules
decide the result. Spherical contact or leaving the play area ends a shot.
Studio tests restore the edited launch document for each retry and keep
campaign times separate. The forecast assumes the supplied planar setup.

`test/orbital-shot.test.mjs` checks stored scenes and source constants.
`scripts/smoke-fronde.mjs` plays all five missions, edits, exports, closes
the browser, reopens each save and wins again before reimporting each file.

### Dominus harbor

[Courrier du port](https://graphysx.specialblend.ca/?app=harbor) uses nine
Dominus Art meshes from `Yanik C++ BCKUP/Media/Models/Dominus Art` at
`f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`. The [source manifest](../public/assets/ports/archive-dominus.json)
records the path, SHA-256, bounds and material counts for each model. The
gallery and the 28 ObjectLibrary placements remain separate from this scene.

| Port mesh IDs | Game use |
| --- | --- |
| `port_market`, `port_windmill`, `port_lighthouse` | Market, mill and lighthouse stops |
| `port_fishhouse`, `port_shipyard`, `port_crateshed` | Fishery, shipyard and home warehouse. The shed uses the decoded binary X. |
| `port_minidock` | One pier per island |
| `port_sunkship`, `port_shippiece` | Two reefs on the second and third routes |

`src/harbor-scene.ts` sets the new positions and fit sizes, water, night
lighting and boat shapes. No historic harbor layout or delivery rules
are inferred from the catalog. A sphere of radius 1 moves horizontally
under Rapier with gravity set to zero. Steering attaches the visual hull
to its heading. The player uses force 24 at 32% throttle or full throttle
with Turbo and a directional speed cap of 9. At night two independent
pilots follow opposing closed paths at Z ±4.6 with cruise speed 5.

The visible rings guide players to the ordered v2 gates. Each checks the
boat center against the trigger bounds. Returning to the warehouse counts
only after the last delivery. Route limits are 45, 55 and 60 seconds.
`src/harbor-app.ts` reads progress from those rules and stores clean
times per route. Studio Test reloads the edited poses, including the
steering visuals, and leaves records alone. `test/harbor.test.mjs` checks
the mesh bindings and clearances. `scripts/smoke-harbor.mjs` drives each
route with directional inputs and tests touch and cold Studio replay.

### ObjectLibrary

**Studio → Fichier → Exporter les positions XML** écrit les 61 pivots dans
la grille originale. **Relire les positions XML** applique une modification
annulable à la grille, y compris aux emplacements vides. La galerie
d’inspection de 65 modèles reste indépendante. [Transfert des positions](XML_WORLDS_REVIVAL.md#enregistrer-les-positions-dune-composition)

`scripts/vendor-object-library.mjs --archive=PATH --check` reads the pinned
`Archive/bckup/BallZ2015.bckup/Media/ObjectLibrary.xml` action table and compares
every field with `src/content/object-library-catalog.json`. The compact placement
file keeps the 61 rows in order. The port shares 28 pivots with this grid.
Thirteen more X files (nine trees and four camp models) match by basename and
pinned Dominus bytes. The TVMs use the native AirplaneLP mesh and reflected
Prisme positions with generated normals (empty source normals). Five primitives
reuse the Scene3D geometry conventions, TwoWay and Damier. Source records survive
as v2 tags, including mass and material IDs. The editor does not run Newton.
The supplemental [recovery manifest](../src/content/object-library-recovered.json)
pins 12 files in GraphysX and the datalake. Lamp.TVM (1,875 vertices, 3,567
triangles, five materials) matches the second TVM byte for byte. The Lamp.3DS
mesh has the same counts, five material names and bounds under the axis
permutation. The library uses the native TVM pivot, materials and two alpha
values. The strict library now displays 49 of the 61 entries.

**Avec variantes** displays 59 entries, including ten identified archive
variants. MainBoard comes from MainBoard_medPoly.3ds.zip (16,135 vertices,
23,376 triangles, eight materials and its two maps). All eight face lists
are interleaved in the file. The converter follows the original material
face indices and retains their hashes; the PCB map uses its 0–1 UV island.
The fountain.3ds file is a five-vertex draft. Seven plant instances use the matching Dominus
Bush_01 through Bush_04 and tree_green01 X assets. The XML pivots, paths
and transforms remain attached to each source record. The twelve unconfirmed
exact exports are visible as reference records in the strict view. Two
of these, ArcheChinois and SpaceControlTower, remain empty
in both views. The separate 65-model gallery retains its inspection layout.

#### Les dix fichiers des douze emplacements

Dans **Bibliothèque · 61**, choisir une référence absente puis **Cadrer
l’emplacement**. Le repère suit le pivot dans la vue et disparaît avec le
changement de modèle. L’inspecteur du Studio simple affiche le chemin
attendu. Le repère de visite reste hors de la scène et du XML. Les
placements restent éditables même lorsque la géométrie manque.

| Fichier attendu dans `C:\Media` | Position XML | Échelle XML | Source disponible |
| --- | --- | --- | --- |
| `Building\ArcheChinois.TVM` | (0, 0, 50) | 1 | Pivot aussi référencé dans MyWorld Copy |
| `Building\SpaceControlTower.TVM` | (0, 50, 10) | 2 | Pivot seul |
| `Building\Fontaine.TVM` | (0, 0, 40) | 1 | Brouillon fountain.3ds |
| `Mainboard\Mainboard.TVM` | (−8,128361, −9,999997, 0,6957622) | 0,05 | mainboard.3DS et deux textures |
| `PipeSet\valve_handle.X` | (0, −10, 0) | 0,1 | valve_handle.obj et trois cartes |
| `Nature\bush1.X` | (2, 10, 9,8), (3, 10, 8,5), (4, 10, 9,5) | 0,01 | bush_01.x, trois placements |
| `Nature\bush2.X` | (2,28151345, 10, 10,6891356) | (0,02, 0,01, 0,01) | bush_02.x |
| `Nature\bush3.X` | (3,4, 10, 9) | 0,01 | bush_03.x |
| `Nature\bush4.X` | (1,5, 10, 9) | 0,01 | bush_04.x |
| `Nature\green01.X` | (−30, 0, 35) | 0,01 | tree_green01.x |

La passe du 1er janvier 2027 a examiné 2 277 fichiers de modèles ou de
données, dont 1 010 contenus distincts, ainsi que 230 index de conteneurs,
les arbres Git des deux dépôts et les archives imbriquées pertinentes.
Les noms de modèles et les références internes ont été comparés. Les
en-têtes locaux de Unity Projects.zip, tronqué, donnent 14 602 entrées.
Arches.fbx appartient à la scène Unity. Le paquet de modèles CHAYA contient
une porte de Brandebourg. Aucun de ces fichiers ne confirme l’arche chinoise
ou la tour. Plusieurs 3DS compressés sont endommagés. Les dix exports
ciblés restent à retrouver.

Dans `Archive/bckup/BallZ2015.bckup/MeshFactory.h`, CLMeshX active
`SetAlphaTest(true)`. Le SDK fixe la référence à 128. CLDuplicate hérite
du maillage et de l’échelle, puis change uniquement la position. La sonde
[TV3D](../scripts/fixtures/object-library-bush.csv) avec le modèle archivé
`bush_01.x` confirme les trois poses XML, le seuil de 128 et l’échelle
0,01. Les 20 sommets, UV et 10 triangles correspondent au modèle de la
galerie. Les copies conservent chacune leur pivot et une liaison
`xml-duplicate-of` vers Bushx1. Le seuil 128/255 s’applique aux XMESH
de la grille, tandis que le détourage magenta reste une adaptation Web.

Pour refaire la mesure, compiler `scripts/probe-archive-host.cs` en x86
dans un dossier temporaire avec les copies de TV3D65.dll, bush_01.x et
bush1.tga. Exécuter `Probe.exe library-bush` puis vérifier le relevé avec
le script ci-dessous. La mesure porte sur la variante de Dominus.

The Pipe Set 01 archive supplies `valve_handle.obj` with 276 source vertices
and 572 triangulated faces, plus the diffuse, normal and specular TGA maps.
Its GLB retains the provided geometry and the losslessly decoded maps,
the source origin compensated after glTF framing, and the original license
notice. The original X export remains unestablished. The valve is credited
to archangelstudio, Pipe Set 01. [CC BY-NC-ND 3.0](https://creativecommons.org/licenses/by-nc-nd/3.0/)

The supplemental vendor reads original inputs and supports a deterministic check.

```powershell
node scripts/vendor-object-library-recovery.mjs --check --archive=C:/Users/Yanik/codes/GraphysX --datalake=E:/Media/Datalake
```

The new welcome creation journey is documented in [DNA_CREATION.md](DNA_CREATION.md):
choose one structural mutation, compare its actual growth and twin-seed physics,
save the complete variant locally, and open/resume that document in the Studio.
It is a current creation experience, separate from the source-fidelity work below.

| Historical evidence | Current limitation / next recovery |
| --- | --- |
| CubX/CubZ actors and native MenuManager | CubZ's three full actors remain in Archives and its old study in Lab. The distinct [CubX/Atmel welcome](CUBX_ATMEL.md) restores Get2..8, opening, eight original outer selection meshes, Earth/grid, System/Tools, arrow, MenuDomo, source glyphs and sampled terrain. The [CubX workshop](CUBX_ATMEL.md#cubx-actor-and-lettering-workshop) exposes the eight menu actors and eight studies, plus 36 mesh glyphs for editable Studio compositions. CubZ's separate 32 internal keys and common exit are now [explicitly reconstructed](CUBZ_BUTTONS.md) with source numbering and current destinations. Their historical models/destinations, hardware transport and native rendering/solver parity remain unestablished. |
| `FlightXScene.cpp`, pipe1, Airplane | Original TVMs, all 51 surface groups, six BMPs, native pipe placement and Atmel/2011 poses are recovered. SDK forward semantics replace the inferred X-coordinate mapping. Four modern training forms, the 14-gate prototype Pipe Loop and [two Web air races](FLIGHTX_MODES.md) over the DBO ramps and RecTrack5 use shared rules. Native solver/timing/material parity and historical gate/lap layouts remain unproven. |
| Maison, Kitchen, Unity Arena and Common Room | Recovered mesh geometry is reachable, and Cuisine offers the original reference image. Historical lighting and render parity remain open. |
| `CarScene.cpp`, `Vehicule.cpp`, heightmaps and orphan car packs | Atmel and later RacinX are now distinct editable worlds with original TVM parts, source heightfields, 100 later rings and an explicitly adapted Rapier drive. The garage also offers the timed Piste Ovale from the Web prototype, the DBO assembly, a separate OBJ valley, and four recovered vehicles with free driving and two Web time trials (a six-gate jump and an eleven-gate loop). All three race layouts also support a physical Web rival and independent gate counts, including in saved Studio scenes. See [IMPREZA_REVIVAL.md](IMPREZA_REVIVAL.md). Native tire/network/audio parity and bindings for orphan cars remain unproven. |
| Serial/Arduino, TCP, NotesManager | The [device lab](REVIVAL_DEVICE_LAB.md) replays local serial exchanges and CubX programs. Studio retains visual snapshots. Physical device, network and legacy persistence verification remain open. |
| Native shaders, sky and animated menus | Keep source contracts and exact assets. Distinguish modern PBR/JPEG/curve adapters from source parity; avoid promoting every shader study to a game. |

This scan does not exhaustively certify every historical scene or authorize deleting any
archive. It identifies custody, closes concrete exposure/interaction gaps and keeps the
remaining source-linked limitations visible.

## Verification

`test/revival.test.mjs` checks editorial defaults, native placement/mass families and the
complete converted kitchen payload. `smoke-revival.mjs` exercises the real front door,
scoped search, mutations in rendered instance buffers, camera interruption, reduced motion,
both recovered scenes and mobile navigation. Its screenshots live under the chosen smoke
artifact directory and must be inspected. Existing showroom, games, course and editor checks
remain part of qualification; selecting Archives is now a deliberate navigation step.

`test/agent-world-bridge-live.test.mjs` checks actual keyframe/flight simulation, storage
validation, bridge parity, input rejection, namespace protection and document round-trips.
`smoke-archive-worlds.mjs` checks all six explorer worlds: 24+76 loaded Maison/Cuisine
parts without losing edits, Arena atlas, both Room DDS maps and triangle count, undoable
notes, 3D TVA open/reverse, FlightX keyboard/hold/blur controls, mobile layout and teardown.

The first local reception below found four Windows directory `fsync` failures after a
successful checkpoint rename. Follow-up commit `cd7f449` fixes the platform boundary:
file flush/rename errors still propagate, POSIX still syncs the parent directory, and
Windows skips the unsupported directory-handle flush. The unchanged reliability suite
then passes 12/12. Windows namespace/power-loss durability remains narrower and is documented
in `world-service/README.md`. Physical headset/controller and live Nestor/homelab acceptance
are outside this local browser qualification.

### First local reception (historical, superseded by the continuation)

Implementation commit: `22ccd9a`. Typecheck, lint and production build pass. The final
static run reports 1,294 passing tests, four parent-directory `fsync` failures and one skip;
the complete release gate is therefore not green. Both standalone Rapier heightfield and
material-parity probes pass.

Eleven distinct browser journeys were qualified: revival, showroom, showroom-camera,
nestor-request, games, archive-cup, great-slide, map1, level1-2011, suzanne-machinery and
top20. The final discovery/DNA status and lineage boundary changes were checked again
against the final production build, together with the updated Nestor request contract.
The Nestor provider is a loopback fixture; no live model or household service was used.

Local receipts are retained in `output/revival-final-static.log`,
`output/revival-regressions-built.log`, `output/revival-final-journeys.log` and
`output/playwright/revival-regressions/`. Inspected captures include desktop/mobile welcome,
archive collections, the source-camera kitchen, native physics intro and the existing games.
These are local artifacts, not a production deployment or headset acceptance.

### Continuation qualification — 2026-11-12

Final tested implementation: `4c14d61b94d70fd1f56e0a2aa041403a4be7b051`.
The full registered plan executed all **119 default checks**, with the three hardware-GPU
receptions explicitly excluded. It initially passed 116 checks and failed three:

- `ecosystem`: autoplay advanced before the paused-overview assertion. Setup now selects
  the overview through the real UI; the original assertions and independent 7.5-second
  clock-advance test remain. The full targeted journey passes.
- `first-creation`: its old expected tuple contained four destinations. It now requires
  all five destinations to be visible, clickable and at least 44 pixels tall. Desktop and
  phone creation, named save, resume and editor handoff pass.
- `math-lab`: all geometry/parameter/layout checks passed, but one run logged empty-info
  PMREM shader validation errors. The project already records this intermittent pair on
  older `367e957` (see the 2026-10-26 progress entry). The unchanged Math Lab journey passes
  on recheck, and three immediate plus three sky-ready welcome-to-Math-Lab navigations
  all draw correctly with zero errors. No shader error is filtered and no timeout was
  extended. This is a non-reproduced renderer incident, not a claim of a permanent driver fix.

Final follow-ups make motion fields/IDs and numeric buffers share strict runtime/storage
validation, preserve status-400 authoring refusals, and keep FlightX pilot controls in its
usable explorer rather than an idle generic inspector chip. The final source was then
qualified with a fresh build: **1,301 Node tests pass, one conditional skip, zero failures**;
typecheck and lint pass. Ecosystem, first creation, Math Lab, the editor and all six archive
worlds pass on that final build. Both Rapier probes passed in the full run; no physics
implementation changed afterward. All 119 default checks now have passing receipts across
the full run and targeted rechecks; the initial full run itself remains recorded as exit 1.

The unmodified standard web-game Playwright client also passes against the final build;
its screenshot and text state were inspected. Final FlightX mobile framing keeps the whole
plane visible. Six-world diagnostics contain no page errors, failed requests or asset errors.
Source-transform inspection also confirms the two reflected Kitchen parts retain consistent
triangle winding and normals (12/12 and 10/10 triangles).

Receipts: `output/revival-full-release.log`, `output/revival-postgate.log`,
`output/revival-motion-final-contracts.log`, `output/playwright/revival-postgate/`,
`output/playwright/revival-standard-final/` and `output/verify/`. The three GPU receptions,
physical hardware/headset comfort and live homelab/model acceptance are not qualified here.
The original native repository still has only its two pre-existing handoff-prompt edits.
