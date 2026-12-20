# BallZ18 — Level01 and BallAI

Open **Games → BallZ18** or **Archives → BallZ18**, or use
[`?app=ballz18`](https://graphysx.specialblend.ca/?app=ballz18).
The circuit can be edited, saved in **Mes créations**, and reopened in the Studio.

## Native evidence

The read-only source project is `E:/Media/Datalake/bckup/Unity Projects/BallZ18`.
[`archive-ballz18.json`](../public/assets/ports/archive-ballz18.json) hashes the 29 inputs
used by this recovery, including `Assets/!Scenes/Level01.unity`, the scripts, both
ball prefabs, `L1_floor.blend`, the 2018 FBX cage, materials, texture and sound files.
The scene SHA-256 is `8ca853fa395cba169f29bc0e7891db716e4dc854afb46e28ebdc3e0f795ca67a`;
the Blender source is `2af5bcce599a89cd1ec382a42f6a2a93edfee873e5aff129bbd75649e00e6a50`.

The pinned native export contains all eight meshes: `Cube`, `Cube.001`, `Cube.003`,
`Cube.004`, `Cylinder`, `FinishLine`, `StartL` and `StartR`. Local pivots, parent
matrices, Float32 positions, split normals, UVs and material assignments survive.
The previous archive-derived JSON had zero normals and reversed triangle winding;
this export calculates the native split normals and keeps winding through the
orientation-preserving `(x,y,z) → (x,z,-y)` basis rotation. It does not fit or recenter
the individual meshes. `Damier.png` restores the original finish checker texture.

The 2018 `SphereCageBase.fbx` contributes 19,596 vertices / 6,532 triangles. Its raw
mesh is converted from centimetres; the exact Unity child rotation and scale are
then applied beneath the player rigid body. Its FBX scene-root placement is not
mistaken for the prefab's child placement. The wood cube retains its original pose
and colour texture; the roughness source is preserved in the asset manifest.

Both empty prefab containers are at zero. The physical bodies are children:
**BallZ `[-3.84,2,0]`, BallAI `[0.16,2,2.71]`**. Their recorded starts are valid and
separate. Recovery composes the body ancestry and scene overrides before settling
both balls through actual physics. No invented start-position repair is applied.

## Recovered behaviour and explicit adaptations

- Both balls retain radius 0.5, mass 1, torque 5, zero linear drag and angular drag 0.05.
  BallAI uses the scene override of 15 rad/s, rather than its prefab's 20 or C# default 25.
  The `speed=4` field controlled a debug ray; it was not the movement speed.
- All seven named Blender Raceline points drive the rival through native v2 steering.
  `TargetLooper` wraps the path with a one-second cooldown. The target uses its
  source trigger volume with transparent Web rendering.
  A current 5 m/s velocity-feedback pilot prevents the original constant-thrust pursuit
  from overshooting off the track under Rapier. Torque 5 and the 15 rad/s ceiling remain;
  remove `waypoints.cruiseSpeed` in the document to inspect the raw source pursuit.
- The source countdown cues occur at 0.5/1.5/2.5/3.5 s. Both MP3 files are byte-identical.
  The original controller ignored its `isEnabled` flag; the current UI locks player
  input until GO and pauses both the countdown and physics intentionally.
- The half-lap volume keeps its serialized pose. The serialized lap gate is on the
  opposite wall (`x=+10.35`); the playable gate is aligned with the recovered finish
  mesh (`x≈−11.36`). The original gate remains an inspectable hidden evidence object.
- The source times recurring player laps without a terminal win. The three-lap
  challenge, rival standings, fall/retry UI, input handling, halos and camera views
  are current product adaptations. They are not attributed to the native game.
- New compositions step Rapier at the 50 Hz Unity cadence. See the isolated contact trials below.
  Source `Skybox_Desert` is a procedural Unity atmosphere, not the separately recovered
  six-face sky. `clearblue` is the current scenery adapter; Unity sky and wood
  parallax/specular pixel parity remain unfinished.

The app uses one shared host frame loop. Player input uses the same public torque
controller as the saved rival; there is no app-owned second physics implementation.
The source scene and all model resources remain ordinary editable v2 content.
The path cursor, target marker reference and controller configuration survive a
Studio save. Entering Studio freezes the two balls and Ethan's current position
through ordinary API transform edits, so they resume beside the correct target.

## Ethan and the original navigation mesh

The Level01 AIThirdPersonController instance (474715192) is restored in both
BallZ18 entries. Its serialized start is (2.9686143, 0.1, 0.7850505) in Unity.
The navigation mesh and actor use reflected X to match the recovered Blender
course. The character follows the same moving TargetMarker as BallAI.

- [Model source record](../src/content/ballz18-character-model.json) preserves the
  Ethan FBX, EthanGrey material, three original texture bytes and both humanoid
  animation inputs. The GLB has two skinned meshes and 53 retargeted humanoid
  bones per clip. Idle uses frames 445–517 and Walk uses 215.2–244.9 at 30 Hz.
- [Navigation source record](../src/content/ballz18-navmesh.json) extracts six
  tiles, 29 convex polygons, 86 directed links and the height mesh from the
  serialized NavMeshData. The navigator follows polygon portals and valid
  directed links with speed 1 m/s, acceleration 10 m/s², turn limit 120°/s
  and a 0.2 m stopping distance. It replans when the marker moves.
- The Unity profile restores a Rapier kinematic capsule (radius 0.3 m,
  height 1.6 m, friction zero). Its Enemy1 contact advances TargetLooper
  with the shared one-second cooldown. The modern three-lap challenge
  includes the animated character while retaining its previous race contacts.
- Animation retargeting, in-place locomotion, portal routing, ground placement,
  link traversal and the capsule controller are Web adaptations. The source
  Unity Animator's full state machine, root-motion trajectory, avoidance and
  exact PhysX interactions still require a matching Unity player trace.

The Studio exposes the moving character and its child skinned model. Pause,
step, restart, named save and cold reopen use the shared scene runtime.
Regenerate with `node scripts/vendor-ballz18-character.mjs --check` and
`python scripts/vendor-ballz18-navmesh.py --check` (UnityPy 1.23.0).
Both read the original project and write only product assets when run without
`--check`. The source records pin the original inputs by SHA-256.
The source start marks remain in the rules and hidden evidence. Lap timing is a new
run after reopening, rather than a saved race session. Live key/pointer inputs are
never serialized. Restart preserves edits.
Appearance/controller edits on a paused dynamic body retain its live physical pose.

## Level01 physics and contacts

The project records Unity 2020.2.2f1 (068178b99f32). The date in the name of
BallZ18 does not identify the editor that last saved these settings. The
[contact audit](../scripts/audit-ballz18-contacts.mjs) checks the 29 original
digests plus [26 additional inputs](../test/fixtures/ballz18/contact-sources.json).
The original v1 JSON stays byte-stable for existing URLs. Its adaptation notes
describe the first Web version. The following changes apply to newly composed
scenes on both the three-lap route and the recurring Unity profile.

### Bindings in the Unity project

- `ProjectSettings/TimeManager.asset` sets a 0.02 s fixed step, time scale 1
  and maximum frame interval 0.33333334 s. `DynamicsManager.asset` enables
  automatic simulation and PCM with gravity (0, −9.81, 0), solver iterations
  6/1, sleep threshold 0.005, contact offset 0.01 and bounce threshold 2.
  The file contains no explicit solver type. The CPU probe selects PGS.
- `Assets/!Scenes/Level01.unity:1114–1133` attaches MeshCollider 1077327811
  to the stripped object 1077327807 (100000 in instance 1883351263).
  `Assets/Mesh/L1_floor.blend.meta` maps both that object and mesh 4300012
  to Cube. Importer addColliders is 0. This one nonconvex mesh uses cooking
  flags 30 and the Wood physics material (GUID 3aeb7dadc0c69d54d9e5777e9d5631f1).
  Only this mesh supplies course contacts. The seven other Blender objects
  remain visible and editable. The separate wood-textured scene Cube
  (BoxCollider 1282000921) has no assigned physics material. Its unit box
  inherits scale 2 and centre (−5.62, 1.64, −6.23). It is on layer 0.
- `Assets/Prefabs/BallZ/{BallZ,BallAI}.prefab` bind a discrete, unconstrained
  rigid body with gravity to each controller and sphere. The FBX cage is
  visual. The other MeshCollider in BallZ belongs to MouseSensor on layer 9.
  The project matrix excludes layer 9 from contacts with layer 0, including
  the two spheres. `Ctrler.cs:45–60,105–120` sets maximum spin on Awake,
  applies torque in FixedUpdate and tests a downward ray of length 0.5
  against Ground (layer 8) before the impulse of 5. The Web uses the marked
  mesh and a 0.00001 numerical tolerance. This check also runs in Studio.
- Both spheres point to Rubber (52baaeb214519f347a35cf0edfd262ff).
  In `Assets/Standard Assets/PhysicsMaterials`, Rubber gives static and
  dynamic friction 1, combine 3 (maximum), bounce 0.5, combine 0 (average).
  Wood gives 0.449999988 for both friction values and zero bounce, both
  average. Following the [Unity material priority](https://docs.unity3d.com/2020.2/Documentation/Manual/class-PhysicMaterial.html),
  the effective track pair has friction 1 and bounce 0.25. The physical
  box uses Unity's default material assumption (friction 0.6, bounce 0)
  with the same result. The Web preserves its existing pair encoding of
  1 for friction and 0.5/0.125 for geometric-mean restitution. Two balls
  give 0.5. The [Unity physics settings](https://docs.unity3d.com/2020.2/Documentation/Manual/class-PhysicsManager.html)
  and the bench explain why a slow approach must suppress that response.
- TargetMarker (1317858881) uses a unit box scaled to 2 on each axis.
  `TargetLooper.cs` starts at child zero, accepts Enemy1, advances with wrap
  and suspends the trigger for one second. BallAI carries this tag. The
  Web tests the actual sphere against the oriented box at the target in
  all three dimensions with the existing one-second pilot cooldown.
  The generic waypoint radius is a fallback if the marker is removed.
  HalfLapTrigger and LapCompleteTrigger check Player and switch active
  gates. The rules cursor enforces that order. The source profile keeps
  the original finish, the modern challenge keeps its documented correction.
- Two other Standard Assets instances are outside the two-racer port.
  RollerBall (958326414) is on layer 9, excluded from both racers and the
  layer-0 gates. AIThirdPersonController (474715192) has a ZeroFriction
  capsule and targets transform 1317858883. The NavMesh reference resolves
  to `Assets/!Scenes/Level1/NavMesh.asset`. The actor and original navigation
  data are now integrated above. Animated capsule contact parity needs a Unity run.

### Native comparison

The [probe](../scripts/probe-ballz18-physx.cpp) runs the public
[PhysX 4.1.2 source](https://github.com/NVIDIAGameWorks/PhysX/tree/a2c0428acab643e60618c681b501e86f7fd558cc)
in a separate x86_64 Linux process with one CPU worker. The project settings
above drive the bench. It cooks the 132 scaled triangles from the pinned
Blender Cube, using vertex welding at 0.00001, then isolates one pair per
trial. No matching Unity editor or BallZ18 player was located in the scanned
program, tools or Datalake roots. The SDK build is an independent reference.
Unity importer welding, exact solver build and full-scene timing remain open.

The [22 reference samples](../test/fixtures/ballz18/physx.json) store tick,
position XYZ, linear velocity XYZ and angular velocity XYZ in metres, seconds
and radians. Both drops start at the scene poses. Isolated impacts turn gravity
off. The drive starts at rest on the track under torque 5 for 50 ticks.

| Trial | PhysX | Rapier on the same input |
| --- | ---: | ---: |
| Floor rebound at 1.9 / 2 / 2.1 m/s | 0 / 0 / 0.525 | 0 / 0 / 0.525 |
| Moving ball after striking a resting ball at 1.9 / 4 m/s | 0.95 / 1 | 0.95 / 1 |
| Glancing 3, −4, 0 m/s at tick 7 (X, Y) | 2.144, 1 | 2.143, 1 |
| Drop from Y = 2 at tick 30 (Y, vertical speed) | 0.608, 0.981 | 0.634, 0.932 |
| Rolling for 1 s (Z, speed, spin) | 3.621, 7.086, 14.173 | 3.616, 7.094, 14.250 |

At 1.9 m/s the earlier 60 Hz floor response was 0.475 m/s. The new
`ballz18-unity-contact` marker enables 50 Hz steering, solver ticks and
trigger sampling. The host retains its own frame clamp. Rapier keeps its
own solver iteration model, sleeping, contact offsets and integration.
The adapter checks relative normal velocity against 2 m/s before a substep,
using one step of travel plus 0.02 m for prediction. Rapier JS exposes a
collider coefficient. For a slow approach either endpoint can suppress
restitution under Multiply. A collider involved in any fast approach keeps
its authored coefficient. A slow pair sharing both endpoints with other
fast hits still cannot be adjusted independently. Stacked or repeated contacts and
drift over a full lap remain unqualified. Existing unmarked saves retain
their authored colliders, 60 Hz clock and radius-based pilot.

### Mixed impacts and the navigation target

Four additional trials approach a resting rival and the track together
after five 20 ms steps, with X and downward speeds of 1.9 or 4 m/s.
At tick 7 with (4, −1.9), PhysX gives (0.667, 0) m/s and −1.233 rad/s
about Z. Rapier changes from (0.427, 0.552) and −1.636 to (0.374, 0.138)
and −1.241. The vertical rebound and spin improve while the horizontal
error grows. At 4 m/s downward, vertical speeds are 0.978 and 1.006
against 1. The slow/slow case retains a vertical residual. The tests
bound position, velocity and spin separately and retain all 18 controls.

In `Assets/!Scenes/Level01.unity:756–815` the enabled Standard Assets
AIThirdPersonController instance targets the active TargetMarker at local
(0.72, 6.3100014, 8.430002). The scene data GUID
`b14dc1da4114f9f429c30fceb9ed8528` matches `Level1/NavMesh.asset.meta`.
Under `Standard Assets/Characters/ThirdPersonCharacter`, the prefab
(lines 2384–2413 and 2596–2606) enables root motion, speed 1, acceleration
10, angular speed 120 and stopping distance 0.2. Scripts/AICharacterControl.cs
disables agent rotation, calls SetDestination on the target and passes
desiredVelocity or zero to the character. The Web navigator and animation
adapter use these recovered inputs. A matching Unity player trace with the
active agent, root motion and ball is still needed for contact parity.

### Repeat the CPU comparison

Use a scratch checkout of the pinned SDK. With GCC 13.3, CMake 3.28 and
static release libraries, the local build used the SDK public CMake project,
`TARGET_BUILD_PLATFORM=linux`, `PX_GENERATE_STATIC_LIBRARIES=ON` and
`PX_FLOAT_POINT_PRECISE_MATH=ON`. The generated makefiles used -O2 and
disabled warnings in place of -Werror. The SDK source files were unchanged.
Set SDK to the checkout and LIB to the release directory containing the
six static libraries. Run from the Web repository on Linux.

```sh
g++ -std=c++14 -O2 -DNDEBUG -DPX_PHYSX_STATIC_LIB -I"$SDK/physx/include" -I"$SDK/pxshared/include" scripts/probe-ballz18-physx.cpp -o "$TMPDIR/probe" -Wl,--start-group "$LIB"/*.a -Wl,--end-group -pthread -ldl
node scripts/probe-ballz18.mjs input "$TMPDIR/input.txt"
"$TMPDIR/probe" < "$TMPDIR/input.txt" > "$TMPDIR/out.txt"
node scripts/probe-ballz18.mjs summarize "$TMPDIR/out.txt"
```

The [comparison test](../test/ballz18-contacts.test.mjs) runs without the SDK.
It checks each component, including both sides of the bounce threshold.

## Reproduce and verify

`scripts/export-ballz18-blender.py` runs with Blender 2.79b and auto-execution disabled.
It writes only the explicitly chosen output. The pinned export and original cage
fixtures make the vendored conversion reproducible without installing Blender:

```powershell
node scripts/vendor-ballz18.mjs --check
node scripts/audit-ballz18-contacts.mjs
node --test test/ballz18-contacts.test.mjs test/ballz18.test.mjs test/torque-waypoints.test.mjs
node scripts/audit-revival-census.mjs --archive=C:/Users/Yanik/codes/GraphysX
node scripts/verify.mjs --wait
```

`smoke-ballz18.mjs` checks native bounds, the real Games/Archives entries, Ethan's
skinned animation and navigation before and after saving, countdown,
input release, grounded jumping, actual three-lap player and rival physics, pause,
edit-preserving restart, full Studio/IndexedDB/cold reopen, saved AI execution and
320/390/844 layouts. Its test driver only submits ordinary steering; it cannot move
the body or alter gates/scores. `smoke-ballz18-lifecycle.mjs` checks delayed metadata
against foreign same-ID documents and a world already handed to Studio.
`smoke-ballz18-contacts.mjs` checks the source capsule and shared Enemy1 marker
advancement as well as the existing source profile before and after a
camera edit, named save and browser process restart.

The linked checks describe coverage. Actual local, hosted CI, deployed-revision and
public-browser results belong to the delivery commit/PR and its receipts, not to the
mere presence of these scripts. Machine-only custody receipts under
`output/ballz18-revival/` compare protected checkouts and source bytes. This recovery
does not authorize deletion of any historical archive or backup.
