# Impreza: native parts and the two CarScene worlds

Open **Archives → Impreza · les mondes retrouvés**, or `/?app=impreza`.
The welcome offers Atmel, RacinX, two archive driving studies, model inspection, free driving with keyboard or
simultaneous touch, reset, pause and an editable Studio copy. Studio copies the current
authored document, preserving edits and additions made through the API, at its recorded
departure. Normal mode records a settled start; source-height replay records the native
high start. A driven position is not captured as a baked pose. Save/Export use the existing
editor. Chapter selection and the departure reset reload the original source composition.

## CarX, RacinX et le dépôt

**CubX Atmel → L’accueil complet → TOOLS → Lancer CarX** reprend la chaîne
d’Atmel. `AtmelCubx/AtmelCubx/Area.cpp:263–266` ouvre `CARX_GUIMODE`.
`TV3DCEGUI.cpp:222,312–313` construit et affiche le formulaire.
`CarXGUI.cpp:31–44` relie `CarX/Welcome/bLaunch` à `SelectScene(CAR_MODE)`.
Le bouton Web ouvre la conduite sur le terrain Atmel. `CarScene.cpp:24–33`
instancie le joueur 666 et trois autres instances du même véhicule. La
disposition du formulaire CEGUI reste à retrouver.

Dans `Yanik C++ BCKUP`, RacinX démarre sur le sélecteur de ciels et RacinX2
sur le menu Setup. Les deux `CarXGUI.cpp` relient le bouton Launch à
`Load3DScene(CAR_SCENE)`. RacinX commente la création de cette interface.
RacinX2 la crée, mais son bouton Setup lance `MODULE_LOADING_SCENE`.
La branche CAR_SCENE des deux `Area.cpp` utilise `3DScenes.h` pour créer
une Impreza en (50, −350, 0) avec un décalage de 0,2 en Y. Les trois
adversaires sont commentés. La sélection Web RacinX donne accès à cette
composition.

Les dix `Vehicule.cpp` examinés chargent `chassis.tvm`, `wheel_l.tvm`
et `wheel_r.tvm`. Les fichiers du camion, de la Jeep, de la Primera et
de la GT4 appartiennent au dépôt `Media/Models/cars`. Les cinq archives
de modèles de ce dossier contiennent des modèles et des ressources. La
recherche dans les sources et configurations de la révision `f4cf357`,
les copies de Code, Codes et Tech/Repos du Datalake et ces archives ne
donne aucun chargeur pour les quatre véhicules ni pour `terrain.dbo`.
Les deux parcours du dépôt conservent leur sélection Web.

### Essai réseau et son

Dans **Garage → RacinX → Essai réseau**, le bouton d’envoi reproduit le
programme autonome `RacinX2/TCP.cpp:12–13`. Le client de
`TCPComm.cpp:65–85,125–138` transmet `Alouette` en huit octets ASCII,
sans terminateur. Le serveur reçoit le texte. Le Web relie les deux
extrémités avec MessageChannel dans le navigateur, sans connexion au
réseau local. Un essai TCP sur l’interface de bouclage a confirmé les
octets reçus pour les deux formats.

Le second bouton transmet la pose de l’Impreza en utilisant séparément
`SendMatrix` (`TCPComm.cpp:140–153`). Les 16 flottants de 32 bits
suivent l’ordre de `cTV_3DMATRIX` dans `Archive/GNet/Deps/Include/TV3D65/tv_types.h:714`.
La conversion inverse le repère Z et retire les 400 unités de présentation.
La dernière ligne donne la position native. Le transfert laisse le document
Studio intact.

Les deux `CarsManager.cpp` de RacinX commentent la création du transport,
la réception et l’envoi. Le récepteur texte laisse la conversion en
commandes au stade de commentaire. Atmel appelle la connexion et la
réception, mais son `SendPosMatrix` envoie le texte `Alouette`. Aucune
de ces branches ne fournit une course réseau complète. Les dix
`InitSound` sont vides, tout comme la méthode appelée dans `CarPhysics.cpp`.
Le Garage conserve le silence d’origine.

Les deux copies de `TCPComm.cpp` de RacinX ont le SHA-256
`0e3f5054ddb2aa87eaa2009391c30e23db41357addf1255fbd68ba8a773146f0`.
Les deux `CarsManager.cpp` ont le SHA-256
`061e6511cf54ad042734dfa7a603cae708ccecf731bc458f114e668f0557f815`.
Le contrôle `test/impreza-worlds.test.mjs` vérifie les octets et le repère.
Les parcours `smoke-impreza.mjs` et `smoke-motor-park.mjs` couvrent le
lancement, le transfert et les deux terrains du dépôt.

## Source custody

`scripts/vendor-impreza-worlds.mjs` reads the native GraphysX archive without writing to it.
Seventeen pinned inputs, exact hashes, source bounds, counts, original wheel offsets and
generation-specific placements are recorded in `public/assets/ports/impreza/manifest-v2.json`.
The earlier manifest stays available at its published URL for previous releases.
Regenerate or check with:

```powershell
node scripts/vendor-impreza-worlds.mjs --archive=C:/Users/Yanik/codes/GraphysX --check
```

The source folder and its pre-existing edits remain in place. This recovery is not a
deletion clearance or an exhaustive certification of every C++/C#/VB project.

## Recovered

- `chassis.TVM`: 1,883 vertices / 2,436 triangles, exact body/glass/underbody face groups.
- `wheel_l.TVM`, `wheel_r.TVM`: 674 vertices / 690 triangles each, independent native origins.
- Original ChassisSTi, Windows, Undercarriage and Wheel BMP bytes and TVM UVs/normals.
- Atmel `CarScene.cpp`: the all-black 1024² CarHeightmap, 512m field, player and three witnesses.
- Later RacinX `CarScene.cpp`: the complete 512² RecTrack5 DXT1 red height channel,
  Winter sky binding and 100 copies of the native `ring.tvm` at `[10*i,-397,10*i]`.
- The later branch comments out opponents. It is not merged into an invented historical race.

TVM parsing follows counted MSTA/MVER/MI16/MATT/MGRO/MGR3/4 chunks through MEND,
validates bounds and material groups, and hashes any trailing bytes. It does not scan raw
bytes for guessed markers. Native `[x,y,z]` becomes `[x,y,-z]`; winding follows authored
normals. Model payloads omit generic fitting bounds so the loader retains their metre
scale and pivot instead of independently recentring the chassis and each wheel.

## Explicit adapters and remaining limits

Every scene root is translated +400Y, preserving relative source placement. The normal
start sits on the ground; “Rejouer la chute du C++” uses the original +100.2m or +50.2m
chassis drop. That high-energy impact can roll the car; reset returns it upright at the
settled departure. Atmel opponent 0 is separated six metres left to avoid its native overlap
with the player. Witnesses have no invented AI or networking. Most RacinX rings lie
beyond the 512m terrain; there is no recovered completed checkpoint/lap binding.

Rapier raycast vehicles run inside the existing shared fixed physics substep. Source
mass 1500, rear drive 3000, front steering limit 45°, 10° per source-frame and rear brake
2000 inform the adapter. Force units, suspension tuning, traction, speed limit, hull mass
properties and the chase camera are modern choices.
Digital controls reduce the steering limit with speed (`45° / (1 + .035 * speed²)`),
retaining the source maximum at rest while avoiding instant full-lock at rally speed.
The rough RacinX field can stop the original low bumper on abrupt relief; it is an
archived exploratory terrain. The historical checkout’s
`Deps/Include/TV3D65/CTVPhysics.h` names the first three wheel parameters after
the vehicle ID as `fMass`, `fWidth` and `fRadius`. The source uses 25 mass units,
0.5 width and 0.372 radius. Rapier already uses the 0.372 radius. Its raycast
wheel has no separate width or rigid-body mass. The manifest pins the SDK header.
The source centre-of-mass call `[0,-1,10]` is retained as evidence.
Wheel spin is a rolling phase derived from chassis speed; it is not a recovered drivetrain.
The source wheel mass 25 is recorded in the manifest; raycast wheels have no separate
rigid-body mass in the web adapter.

TV3D 6.5 confirms the source texture binding on the three mesh groups. Body
receives `Windows.bmp`, glass receives `Undercarriage.bmp` with a gray second layer
and additive blending, and the underbody receives `ChassisSTi.bmp`.
The Windows Direct3D 9 captures held the camera and mesh fixed. Restoring the intended
texture slots recovered the rally livery. Keeping additive glass still showed the
rear body art through the cabin. The Web version keeps the intended slots and its
opaque PBR glass for the restored livery, with corrected web texture orientation.
Terrain extents interpret `fWidth*256`; the RacinX renderer/collider resamples the retained
512² field to 128 segments per side. Closed TV3D terrain/tire/render parity is unproven.

RacinX's water class uses y=85 in native coordinates and y=485 under the Web presentation
lift. The terrain lies below that plane, so its Studio entity starts hidden. When shown, it
uses the full 4096-unit floor, the 16 repeats and the signed DUDV produced by TV3D, with
the Web reflection and refraction captures. `InitSound()` in the recovered vehicle sources
is a stub. The archived network source has no complete vehicle multiplayer loop.
The modern oval/hillclimb courses and separate selector prototype still have no
confirmed binding to these historic CarScene modes.

## The depot and two driving studies

[Les tremplins](https://graphysx.specialblend.ca/?app=impreza&world=ramps&vehicle=truck)
opens the full terrain.dbo composition.
[La vallée](https://graphysx.specialblend.ca/?app=impreza&world=valley&vehicle=primera)
isolates the original terrainbase.obj at its own scale. Choose truck, jeep,
primera or gt4. Changing chapter, vehicle or resetting starts a fresh
composition. Send a scene to Studio to keep the editable departure,
four active wheels, three parked displays and independent collision surfaces.

[The conversion record](../src/content/motor-park.json) covers 25 files in
`Yanik C++ BCKUP/Media/Models/cars/` at GraphysX
`f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`. It contains input and output SHA-256,
3DS object names and face counts, TVM texture ids resolved to filenames,
wheel centres, pivots and both DBO matrices. The corresponding subtree was
absent from the alternate Datalake checkout at
`e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d`.

### The recovered composition

`vehicle/terrain.dbo` is a MAGICDBO v1 export by gile[s] 1.32. Its root frame
has two child frames linked as siblings. Field 102 of each child is the
local matrix. Fields 111 through 116 in each mesh supply vertex format,
stride, counts and buffers. Reflect Z and reverse triangle winding.
The terrain at byte 286 scales X and Z by five. The ramps at byte 53594
translate Y by −11.249957084655762 independently of that scale.
Each of the 1,922 terrain triangles and all 220 ramp triangles match
the corresponding OBJ positions rounded to four decimals. This recovers
the five OBJ names and editable pivots while retaining the DBO vertices,
normals and texture seams. A common lift of 7.349957084655762 puts the
Box01 deck at zero without disturbing the two frame transforms.
The standalone valley uses +19.988014 to bring its basin to zero.

Texture records 141–145 name floor.png, terrain_lightmap.png and their
UV channels. The terrain uses both sets. The converter flattens the tiled
floor and twice the lightmap product into one 512² texture for the existing
mesh material. The ramps sample the original lightmap directly. The separate
valley uses the OBJ UVs and the floor tile alone. Lighting, filtering and
the resulting Web colours are adaptations. The local DBO decoder reads
only the required chunks. Its output excludes exporter registration data.

### Models and driving

- FreeCar.tvm matches all 661 triangles in both copies of primera.3DS,
  comparing (x,z,y) with tolerance 0.0001 per component before Web conversion.
  MGR4 texture slots reference PRIMERA.BMP and the matching wheel maps in
  the post-MEND table. Groups 11–13 have empty slots and reuse the other
  front wheel's three maps. Wheel groups FL, FR, RL, RR are 11–13, 2–4,
  8–10 and 5–7. Display scale is 0.01.
- GT4.tvm has 8,345 triangles. gt4.3DS names front, rear and brake objects.
  Groups 0/2, 12/10, 9/8 and 13/11 form the rolling assemblies. The 7,542
  vertices of groups 5 and 6 form the chassis hull. Glass, trim and lights
  are attached visual children. GT4 WORK.jpg follows the TVM slots.
  Display scale is 0.073. Both cars rotate 180 degrees after Z reflection.
- Jeep.tvm has 1,560 triangles including a rear spare. The Jeep.3DS group
  counts agree. The TVM table supplies no texture paths. Use ochre paint,
  glass and four separate tire.x road wheels. Rotate +X toward −Z after
  reflection and scale by 0.4. Half-track is 0.93, Y −1.18 and Z ±1.36.
- vehicle/truck.x and tire.x have identity frames, 782 and 168 faces and
  one diffuse material each. Both truck.bod and truck_test.bod name truck.x
  at byte 4. The remaining binary physics fields are opaque. Use +X toward
  −Z for the truck and the tyre's existing X axle. Half-track 0.98, Y −0.28,
  Z −1.35 and 1.93 are fitted to the wheel openings.

The four new rigs use adapted Rapier suspension, rear drive force 4600,
mass 1500, radii 0.497, 0.2943 or 0.33 and speed cap 24. Spawn points,
parked exhibits without collision and the choice of vehicle belong to the Web
garage. AtmelCubx/AtmelCubx and the RacinX and RacinX2 backups each load
chassis.tvm and wheel_l/r.tvm from Vehicule.cpp:20. A tracked-source
search across CPP, H, CS and VB for FreeCar., primera.3ds, Jeep.tvm,
GT4.tvm, jumps.obj, terrainbase.obj, truck.x and tire.x found no binding.
A historical launch of these driving studies remains unverified.

Run `node scripts/vendor-motor-park.mjs --archive=PATH --check`,
`test/motor-park.test.mjs` and the locked motor-park and impreza journeys.
The park test drives all eight combinations, updates both scenes through
Studio, exports and reopens them across process restarts and exercises
touch and reimport. The original Impreza asset IDs and URLs are unchanged.

### Two Web time trials

Choose **Contre-la-montre** after choosing the ramps or valley. Existing
links still open free driving. The four rigs, wheel mounts and terrain
colliders are unchanged. The race layouts, starting positions, non-blocking
arches, clock and records are Web designs. The source search above establishes
neither a period race nor a vehicle binding for these assets.

- [Jump](https://graphysx.specialblend.ca/?app=impreza&world=ramps&mode=rally&vehicle=jeep)
  starts on Duplicate01 at X 5, Z −22 (surface Y −7.93), below the Box01
  drop. In a straight full-throttle pilot from the free start, the truck,
  GT4 and Primera lost their line on landing. Starting on the slope lets
  all four climb. Five controls lead to an airborne finish at Z −161,
  beyond the end of the deck at −151.79.
- [Valley](https://graphysx.specialblend.ca/?app=impreza&world=valley&mode=rally&vehicle=gt4)
  starts at the basin origin and returns through the same spot after ten
  controls. Turn left, follow the western ridge via X −125, descend to
  the basin and turn back under the gold arch. Parked vehicles move east
  of the racing line. The initial overlap with the finish cannot score.

The course tables in [motor-park.ts](../src/motor-park.ts) use metres
in the registered Web frame. Heights are vertical triangle intersections
at gate centres rounded to 0.01 m, except for the airborne arch. The
sixth ramp and eleventh valley volumes end their respective single laps.
The dashboard shows the next bearing relative to the car and horizontal
distance. The Garage stores best times by route and vehicle outside the
scene. Piste Ovale keeps its original storage key.

The locked **motor-rally** journey drives all eight through the actual
vehicle controller, observes ordered progress and checks for wheel lift
beyond the ramp lip. It edits and exports both starting grids in Studio,
restarts the browser, drives both stored copies and reimports the exports.
The smoke also covers keyboard, two-finger input, restart and record isolation.

## Shared vehicle vocabulary and validation

### Piste Ovale display model

The Garage uses the original green MGR4 surface from `AtmelCubx/PisteOvale.tvm`.
The 264 vertices, 236 triangles and single untextured material match the second
copy in `Yanik C++ BCKUP/Media/Models`. The table uses the native mesh origin at
1:29 scale. The original CarScene source binds its own terrains. The previous
track asset ID remains available for scenes saved with it. Regenerate and verify
the conversion with `node scripts/vendor-piste-ovale.mjs --check`.
[Original TVM fixture](../test/fixtures/piste-ovale.tvm).

`steering.vehicle` describes chassis-local suspension attachments and wheel entity ids,
radius, spring/damper/traction tuning, drive/brake force, steering rate/limit and speed cap.
`steerLive(id,{thrust,turn,brake})` is transient. Wheels are ordinary non-physics root
entities projected from the current chassis and suspension, including paused teleports.
Absolute heading writes are rejected for vehicle rigs: heading follows the actual body.
Host transient namespaces cannot be referenced by authored wheel attachments.

AtmelCubx/AtmelCubx/Simulation.cpp:48 calls the player's ManageInput in
CAR_MODE. Vehicule.cpp:205–278 and 301–336 choose Up before Down and
Left before Right, then apply Right Control independently to both rear
handbrakes (2000). Down commands negative rear torque. The keyboard
and touch controls share those priorities, with Space retained as a Web
shortcut. The browser test drives the actual chassis, measures four
contacts, steering direction and brake deceleration, then checks opposite
keys and releases while braking. The steering aid still reduces the
45-degree limit at speed. Rapier suspension and grip remain adaptations.

Yanik C++ BCKUP/RacinX and RacinX2 contain the same Vehicule branches.
RacinX/Input.cpp:208–224 prioritizes the same arrows for strafe/walk.
CarScene.cpp:106 sends SetEngineValues to opponents. This does not
establish a matching live player input loop or working network races.
The Web RacinX world uses the Atmel binding. InitSound in Vehicule.cpp
does not supply an engine recording.

### Redressement et poursuite des deux CarScene

En conduite sur **Atmel** ou **RacinX**, **P** redresse le châssis à sa
position actuelle et le soulève de 0,2 unité. **O** le replace en
(0, 5, 0) dans le repère TV3D. La translation de présentation de 400
unités place donc la voiture à Y = 405 dans le Garage. La chute qui suit
est longue. **R** revient au départ habituel et **Échap** met en pause.
Les boutons Redresser et Origine donnent accès aux mêmes actions au
toucher. Les parcours du dépôt et l’ovale gardent P pour la pause.

Les trois copies de `Vehicule.cpp` (AtmelCubx, RacinX et RacinX2)
ont le même SHA-256
`bf74e4b916e3544cddc7e7f37a23dca872df5ddacfe63483dc569034324d61f4`.
Les lignes 263–275 appellent `VehicleReset`, remettent la rotation à
zéro et fixent la position. Le Web déclenche l’action une fois par
pression. Rapier remet à zéro les vitesses et les roues, puis reprend
la simulation. Le départ enregistré et la révision de la scène sont
préservés. La réponse exacte du solveur reste à comparer.

**C** ou **Caméra C++** active la poursuite du châssis.
`AtmelCubx/AtmelCubx/CarScene.cpp:38,70` et
`Yanik C++ BCKUP/RacinX/3DScenes.h:238,285` donnent le champ de 45°,
les plans 0,1 et 1 000, le décalage local (0, 5, −15) et la cible à
l’origine du châssis. Le décalage Web (0, 5, 15) suit la rotation
complète de la voiture. Sur mobile, la projection remonte de 12 % de
la hauteur de l’écran pour dégager les roues au-dessus des commandes.
Le suivi direct reprend la mesure du même
[appel à vitesse 1 000 dans FlightX](FLIGHTX_REVIVAL.md#atmel-flight).
Le banc TV3D de cette passe a échoué à l’initialisation du tampon de
profondeur Direct3D 9. La réponse exacte sur le châssis reste à mesurer.
Le cadrage Web lissé reste le choix initial. Le retour à l’inspection
rétablit les paramètres de la caméra du Garage.

Controllers follow body lifetime. Solver snapshots include their configuration, held
controls, steering and wheel phases; backend tests verify exact continuation after a
mid-turn restore and kinematic host suspension. Exported documents never retain held keys.
The application uses the shared host frame subscription and camera helpers, with no extra
renderer, physics world or animation loop. The `impreza-driver` tag leaves the generic
BallZ play HUD/camera out of this application.

Focused checks: `test/impreza-source.test.mjs`, `test/impreza-worlds.test.mjs`,
`test/vehicle-physics.test.mjs`, `test/live-steering.test.mjs`, and
`scripts/smoke-impreza.mjs`. The browser journey checks the real native hull/length,
wheel alignment, input-driven movement/turn/brake, both worlds, source drop, blur/reset,
Studio/save/export/reload, changed-world preservation, 390/320px simultaneous touch and
44px controls. Shared runtime changes require `npm run verify -- --wait` before release.
CI Node/build results, local WebGL proof and public deployed UI acceptance are separate.

### Piste Ovale time trial

Open `?app=impreza&world=oval`. In GraphysX at
`f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`, the active RacinX
`CarScene.cpp` lines 31–55 set up a car and diagonal test rings.
The playable pairing comes from `web-prototype/src/race-definitions.ts`
lines 861–892 (Impreza 3DS, start 29/4.4/5), and
`web-prototype/src/race-scene.ts` lines 4545–4564 (half scale, up to ten
spaced deck vertices). See [source hashes](FLIGHTX_MODES.md#prototype-sources).

The current race keeps this start and scale with the TVM Impreza rig and
a static triangle collider on the gallery's native-origin TVM. The 56
deck faces are flat at Y 5.2 before scaling. Wall stations nearest X+
give X 46.33 and 70.34 at Z −1.93. The Web arches use a fitted ellipse
of radii 29.17 and 39.35 centred on Z −0.965. Nine blue checkpoints
precede the gold finish. Ordering, timing and `graphysx.racinx.oval.v1`
are current choices. The prototype checked half/finish zones and
required all its pickups in any order (race-scene.ts lines 9809–9844).
The separate Atmel and RecTrack5 worlds retain their original surfaces.

`archive-courses` starts with the keyboard and drives the lap with
steering and throttle inputs based on the observed chassis pose. It
also runs both courses again after a Studio edit and cold browser restart.

### Garage duels

Select **Duel** on the [oval](https://graphysx.specialblend.ca/?app=impreza&world=oval&mode=duel),
[ramps](https://graphysx.specialblend.ca/?app=impreza&world=ramps&mode=duel)
or [valley](https://graphysx.specialblend.ca/?app=impreza&world=valley&mode=duel).
The player starts immediately. After three seconds, the car with the red
marker sets off. The first complete gate sequence wins. Equal elapsed times
tie. Only clean player wins can improve the local duel best, isolated by
track and selected vehicle from solo records. Pause and restart affect both.

At archive f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25,
`AtmelCubx/AtmelCubx/CarScene.cpp` lines 24–34 place the player and
opponents at (0, −300, 0) and (0, −300, 10i).
`Yanik C++ BCKUP/RacinX/CarScene.cpp` lines 25–41 initialize the client
and player but comment out the opponent loop. Lines 98–109 read inputs
and forward engine values. Neither excerpt supplies a local racing AI.
The Web duel leaves both chapters untouched. Original model and terrain
pins remain in the manifests above and in `scripts/vendor-piste-ovale.mjs`.

The second car uses the same vehicle factories and physical collisions.
[Garage composition](../src/garage-duel.ts) adds a second Impreza at
(25.4, 4.4, 5) or the GT4 at X 1.6 on the ramp and −3.6 in the valley,
using the same ground reference as the player. These offsets, the red
marker, the stagger and [control law](../src/garage-driver.ts) are Web
choices. The oval follows a 26.3 × 36.5 m inner ellipse (semi-axes)
with a 0.26 radian lookahead and a 7 m/s cruise target. The jump uses
full power 3.4 m left of the gate centres. Valley cruise targets 9 m/s
and 18 m/s on the climb after the fourth gate. Steering is −2.9 times
the sine of the heading error, clamped to the live input range.

Each car has its own four wheels and subject in the existing v2 rules.
The host feeds ordinary steering inputs during simulation in the Garage
and reopened Studio copies. A raw headless step without host frames
does not run the driver. The Garage's stepped controls sample it every
100 ms or less. The car can get blocked or miss a gate after contact.
Restart returns both to their grid positions. The race panel and personal
records stay in the Garage. Studio stores the scene, vehicle rigs and
rules, not a running score. Retain the scene ID, rival tag and identifiers
when editing to keep the automatic driver.

The locked `garage-duel` journey covers both outcomes on all three
courses, reset, pause, separate records, narrow touch, Studio edit,
export, cold replay through gate one with both cars and reimport.
