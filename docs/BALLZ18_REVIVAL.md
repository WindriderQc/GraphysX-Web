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
  `TargetLooper` wraps the path with a one-second cooldown. The current arrival
  radius 2.25 and transparent target marker are disclosed collision/visibility adapters.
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
- Rapier 60 Hz replaces Unity/PhysX 50 Hz. Source friction 1 and bounce 0.5 require adapted
  pair coefficients under Rapier's combination rule. Solver equivalence is not claimed.
  Source `Skybox_Desert` is a procedural Unity atmosphere, not the separately recovered
  six-face sky. `clearblue` is the current scenery adapter; Unity sky and wood
  parallax/specular pixel parity remain unfinished.

The app uses one shared host frame loop. Player input uses the same public torque
controller as the saved rival; there is no app-owned second physics implementation.
The source scene and all model resources remain ordinary editable v2 content.
The path cursor, target marker reference and controller configuration survive a
Studio save. Entering Studio freezes both current physical poses through ordinary
API transform edits, so an advanced saved pilot resumes beside the correct target.
The source start marks remain in the rules and hidden evidence. Lap timing is a new
run after reopening, rather than a saved race session. Live key/pointer inputs are
never serialized. Restart preserves edits.
Appearance/controller edits on a paused dynamic body retain its live physical pose.

## Reproduce and verify

`scripts/export-ballz18-blender.py` runs with Blender 2.79b and auto-execution disabled.
It writes only the explicitly chosen output. The pinned export and original cage
fixtures make the vendored conversion reproducible without installing Blender:

```powershell
node scripts/vendor-ballz18.mjs --check
node --test test/ballz18.test.mjs test/torque-waypoints.test.mjs
node scripts/audit-revival-census.mjs --archive=C:/Users/Yanik/codes/GraphysX
node scripts/verify.mjs --wait
```

`smoke-ballz18.mjs` checks native bounds, the real Games/Archives entries, countdown,
input release, grounded jumping, actual three-lap player and rival physics, pause,
edit-preserving restart, full Studio/IndexedDB/cold reopen, saved AI execution and
320/390/844 layouts. Its test driver only submits ordinary steering; it cannot move
the body or alter gates/scores. `smoke-ballz18-lifecycle.mjs` checks delayed metadata
against foreign same-ID documents and a world already handed to Studio.

The linked checks describe coverage. Actual local, hosted CI, deployed-revision and
public-browser results belong to the delivery commit/PR and its receipts, not to the
mere presence of these scripts. Machine-only custody receipts under
`output/ballz18-revival/` compare protected checkouts and source bytes. This recovery
does not authorize deletion of any historical archive or backup.
