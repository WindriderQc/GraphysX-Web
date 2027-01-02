# FlightX: original models and source poses

Open `?app=flightx&view=source` for the original source inspection scene. It uses the
ordinary Studio, with keyboard/touch controls, Save, Export, undo and the shared world API.
**Archives → FlightX · l’avion retrouvé**, or `?app=flightx`, now opens the
[four modern training forms](FLIGHTX_MODES.md), with a separate source comparison link.

## Atmel flight

Click **Piloter · Atmel** in the source workbench, click the sun or **Soleil · FlightX** in the complete CubX welcome, or open
`?app=flightx&view=source&pilot=atmel`. This starts the original plane and pipe
in Studio with the inspection rings hidden. **Poursuite Atmel** toggles the
chase camera. **Vue de visite** frees the camera for editing. W/S, arrows,
Space and R use the existing source pilot controls. On touch, hold **↓** and
**Espace · piqué** together for the stronger downward pitch.

The Atmel pose uses the [CubX atmosphere](CUBX_ATMEL.md#ciel-et-eau-de-laccueil).
A launch from CubX carries the current phase into the 43.2-second cycle.
Direct launch starts at midnight. `Area.cpp` updates the sky in FLIGHTX_MODE
and comments out the water draw. The Atmel pose hides the Web ground and
guide rings. The 2011 pose and guided visit retain their inspection lighting.

Atmel `Area.cpp` lines 162–174 and 249–254 link `pSoleil` to `FLIGHTX_MODE`.
The SDK's `CTVCamera.h` identifies the end position and aim as mesh-relative.
The source offset (0,250,−800) becomes (0,2.5,8) with the world scale and Z
reflection. The camera looks at the plane origin. Narrow viewports increase
the distance along that same line. With the original Airplane.tvm, TV3D's
progressive speed of 1000 reached the moving target and rotated offset on
the first update at both measured rates. The direct Web follow agrees within
0.00001 Web units on all sixteen poses. See the [camera traces](../test/fixtures/revival/tv3d-camera.json).
The camera selection is transient. Save and Export keep the scene and the
authored visibility of its markers.

## Recovered

The read-only importer records **30 source hashes**: the host and camera header, all twelve surviving
`FlightXScene.cpp/.h` copies, the 2011 scale constructor, SDK mesh header, original
textures and byte-identical release model copies.

| TVM | Vertices | Triangles | Surface groups |
| --- | ---: | ---: | ---: |
| Airplane | 10,261 | 11,168 | 48 |
| Pipe | 1,432 | 2,160 | 3 |

The earlier airplane was a StockRoom `.x` substitute with 9,766 triangles. The older
compact pipe conversion had lost its export origin and material groups. Those assets
remain available to their other scene owners; FlightX now references its own source TVMs.

Counted TVM decoding retains positions, normals, UVs, indices, all MGR4 groups and surface
channels, the 0.25 canopy alpha and thirteen one-based texture references. Six original
BMPs are copied byte-for-byte: FUS, WHEEL, WING, RED, HTAIL and VTAIL.
Z reflection and normal-consistent winding are explicit. Neither model is recentered.

Model SHA-256:

- Airplane: `22ad7811b6d39b8bd503c159c424877db8940965e64545aeb61f2bbc23638738`
- Pipe: `36c0b46c8daa424a252b7de0d46a74e65b8807122a7dcb21f44b8ec25de7284a`

## Source poses

Atmel/RacinX place the plane at `(0,0,0)`, scale 1, and the pipe at `(0,-500,0)`, scale 5.
BallZ 2011 uses a plane scale of `(0.1,0.1,0.1)` with the same pipe. Its constructor
explicitly forwards that vector to `SetScale`; its release TVMs match the recovered files.

Web presentation applies a disclosed 0.01 scale and +16Y lift to the composition. The
pipe keeps its large exported X offset: root `(0,11,0)`, scale 0.05, measured world X
bounds approximately 36.495–55.854. Centering it would change the source composition.

**Pose C++ · Atmel** hides modern guide rings. **Pose C++ · 2011** also applies the smaller
plane scale and a close inspection camera. **Pose de vol · piloter** restores the larger
plane, shows modern visit markers, unpauses and follows the aircraft.
These undoable API transactions change named transforms/visibility while retaining labels,
material edits and extra objects. Save/Export retain authored starts, without held inputs.

On compact layouts, pose and flight controls reveal the 3D view even if Inspect was open.
The Atmel overview frames both native objects; the 2011 view inspects the smaller plane.
The ordinary scene envelope extends the camera/fog distances for that composition.
The shelf uses a versioned native-model preview URL so returning browsers do not retain
the previous substitute airplane under an immutable asset URL.

## Forward motion and compatibility

The SDK declares `MoveRelative(float fForward, float fUp, float fRight)`. The first Web
port incorrectly inferred X/Y/Z arguments. Source TVM VTAIL geometry occupies negative Z,
behind the fuselage, so model-forward positive Z becomes **−Z** after reflection.
The Web binding follows that evidence and retains native model yaw. The native matrix and clock probes below establish the rotation channels.
Atmel, RacinX and BallZ 2011 all call `MoveRelative(±1 * ElapsedTime, 0, 0)`
on W/S in FlightXScene.cpp:107–110. The importer checks those calls in all
three files. Atmel passes milliseconds, so at 1/100 scale the source poses
and the Atmel launch use **10 Studio units/s** (1 × 1000 × 0.01). The 2011
mesh scale changes the model size. Both poses use the same world distance.
The guided visit uses 18 units/s. Applying a pose changes the speed in the
same undoable transaction as the transforms and guide visibility. Existing
saved scenes retain their authored speed until a pose is applied.

### Native rotation witness

AtmelCubx/AtmelCubx/Simulation.cpp passes GetTimeElapsed to
CLFlightXScene::ManagePlaneInput at line 113. TV3DMoteur.cpp:54,103–106
selects degree mode and returns AccurateTimeElapsed. The BallZ 2011
TV3DMoteur also sets degrees. The archived x86 TV3D65.dll
(`6ff85701fda2a3bda6ef7abd8e907368e846e99546847606833f3bcd7df69463`)
reports a median 16.925 over 199 warmed frames with 16 ms waits in
[the render probe](../scripts/probe-arduino-rescue-tv3d.cs) using `render`.

FlightXScene.cpp:57–110 takes both axes before either rotation and
passes factor × π/180 × milliseconds into degree mode. FlightXScene.h
supplies roll 0.9, up 0.4, down 0.5, with 0.1 added on down plus Space.
The effective rates are 15.708, 6.981, 8.727 and 10.472 degrees/s.
Compile [the math probe](../scripts/probe-flightx-tv3d.cs) with
`csc /platform:x86` in scratch beside that DLL. Holding Left and Up
for a synthetic second gives native XYZW (0.060315, −0.008320, 0.136395,
0.988782) in one call and (0.060695, −0.000139, 0.136564, 0.988768)
in 60 calls. Reflect X and Y of the quaternion for Web coordinates.
Local X then Z reproduces both results within 0.00001 per component.
Left, Up and W take precedence over Right, Down and S respectively.
New source visits persist the explicit rates and `flightx-tv3d-axes`.
Old scenes retain their rotation order and defaults. The four Web
courses keep their own inputs and rates. The January 2027 x86 mesh probe
stopped at Direct3D 9 depth initialization. The distance is derived from
the C++ calls and the measured clock. Direct native mesh travel, including
the effect of model scale, still needs a device measurement.

Shared `flight.forwardAxis` accepts `"x"` or `"-z"`; omitted values preserve existing +X
worlds. Runtime and storage share validation. W/S moves forward/back; arrows operate
the source Z/X rotation channels. Space adds down-pitch. R and **R · retour au départ**
restore both position and attitude in the source visit, matching the two parts of the
C++ `SetMatrix(identity)` reset in the Web scene's lifted coordinates.
**Redresser sur place** retains the separate Studio convenience.

## Boundaries and qualification

The ground, visit markers, compact framing and PBR are Web adaptations. Recovered MGR4 colors
and alpha do not certify historical appearance: the C++ scene overrides them with
`StdMat`. Native collision response, aerodynamics, SDK timing and authored race/lap
layouts remain unverified. The four intended flight forms are playable as explicitly
modern training layouts; their implementation is documented in [FLIGHTX_MODES.md](FLIGHTX_MODES.md).
The older prototype 14-gate recovery route is not presented as an original layout.

```powershell
node scripts/vendor-flightx.mjs --archive=C:/Users/Yanik/codes/GraphysX --check
node --test test/flightx-source.test.mjs test/agent-world-bridge-live.test.mjs
npm run verify -- --checks=flightx,archive-worlds,editor,roundtrip,startup --wait
```

Shared motion changes require the complete `npm run verify -- --wait` before publication.
GitHub Node/build checks do not substitute for local WebGL verification. Tests cover
counted table corruption, exact assets, both axes, rejected input, pose undo and document
preservation. Browser checks measure geometry/maps/canopy and world bounds, edit materials,
fly, save/export/reload and exercise 390/320px simultaneous touch. Inspect the captures
in the selected artifact directory. Touch emulation is not physical-device acceptance.
The native archive is retained and never rewritten by the importer.
