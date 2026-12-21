# FlightX: four training forms and Pipe Loop

Open **Archives → FlightX · l’avion retrouvé**, or `?app=flightx`.
The menu previews the recovered TVM biplane and offers five choices:

| Mode | Objective | Rules |
| --- | --- | --- |
| `free` | Explore without a timer | No scoring or finish |
| `gates` | Cross three straight gates in order | All three passages required |
| `time` | Complete one vertical looping | Three checkpoints and the return line, within 35 simulation seconds |
| `laps` | Complete three vertical loopings | Ordered checkpoints on every lap; no expiry |
| `pipe` | Fly the horizontal Pipe Loop | 14 ordered passages and local best |

`?app=flightx&mode=time` preselects a form without starting it. The corresponding
values are `free`, `gates`, `time`, `laps` and `pipe`.

## Recovered assets, current courses

The airplane, pipe, six BMP textures, native origins and source-scale evidence are
documented in [FLIGHTX_REVIVAL.md](FLIGHTX_REVIVAL.md). Their vendored bytes and
28 archive source pins are unchanged. The archive is read-only.

The tracker records these four forms as intended FlightX features. No surviving
authored gate/lap layout or aerodynamic solver establishes their original implementation.
These first four choices are **modern training layouts**, with adapted lighting, ground extent, camera,
controls, speed and rules. The menu discloses that distinction before launch.

The previous source workbench remains at `?app=flightx&view=source`. Its Atmel/2011
poses and original-control interpretation are preserved. The comparison link opens it
in a separate tab, keeping the current training document intact.

## Play

- W or Space: advance; S: reverse.
- Up/Down: raise/lower the nose; Left/Right: bank in training or turn in Pipe Loop.
- P or Escape: pause; R or **Au départ**: restart the course.
- Hold **Avancer + Monter**, or W/Space + Up, to learn the vertical looping.
- Touch controls accept simultaneous pointers. Release, pointer cancellation, blur
  and hidden-page transitions clear held inputs. Blur also pauses the flight.

These simplified controls differ from the source workbench, where Space adds
down-pitch and R resets attitude in place. Reduced-motion preference keeps the chase
camera aligned with the world in training. In Pipe Loop the camera follows the heading with a level turn.

The ordinary world API owns all movement, checkpoints, lap counts, simulation time
and results. A transparent kinematic sphere is the plane's passage reference; explicit
box sensors sit inside separate visible rings. Neither shape reproduces airplane
collisions, wingspan contacts or native aerodynamics. There is no private scoring loop,
renderer or animation-frame loop in the application.

## Records and Studio

Completed, synchronized courses save their best time in seconds under
`graphysx.flightx.best.v1` in browser local storage. Free flight has no record. Invalid
stored values are ignored, and newer stored minima are retained when another result
is written. Storage refusal keeps the result for the current session and reports that
it could not be saved. There is no remote leaderboard or server write.

Changing form caches each current document during the visit. **Ouvrir dans le Studio**
passes the complete authored document to the ordinary editor and returns to its saved
departure, with live inputs cleared. Model material overrides, labels and added objects
survive the handoff, Save, Export and local-scene reload. Save or export in the Studio
to retain edits beyond this visit; the menu cache itself is not persistent.

## Qualification

```powershell
node --test --test-name-pattern="FlightX" test/agent-world-bridge-live.test.mjs
npm run verify -- --checks=flightx-modes,flightx,archive-worlds --wait
npm run verify -- --wait
```

Contracts use the real world API, Rapier triggers and shared rules: all four forms,
three laps, skipped gates, timeout, a short throttle lead before pitch, rotated authored
departures, edit preservation and storage failures. Browser reception uses real keyboard
input and simultaneous touch at 390px and 320px, checks pause/replay/blur, expiry,
records, material edits, Studio Save/Export/reload, visible native geometry and errors.
Inspect the screenshots as well as the receipt. Touch emulation does not establish
physical-device acceptance or closed-SDK physics parity.

## Prototype sources

GraphysX `f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25`, SHA-256

| Path | Digest |
| --- | --- |
| web-prototype/src/race-definitions.ts | `0a4f79e320397671d53c16a29f087aa042ecf574c534db62c79030516ef2b3ed` |
| web-prototype/src/race-scene.ts | `ada5f76f620f203c5baa830a3fcc82981d359f69100618dae0aa0019317db516` |
| Yanik C++ BCKUP/RacinX/FlightXScene.cpp | `bf88670e0da456f01299895643d2068d0a79f2f2e39ec5b87285e7bfb763eebf` |
| Yanik C++ BCKUP/RacinX/CarScene.cpp | `a5913d74c88bf0aaf397c2e148ef48ae41b6e76cabaa8a4402a6f525792a9eaa` |

`?app=flightx&mode=pipe` selects the prototype's flightx-pipe start
and all 14 positions, yaws and scale factors (race-definitions.ts:750–796,
shared through src/pipe-loop.ts). The prototype's buildFlight at
race-scene.ts:4864 rotates the tube −90° around X and scales by 0.15.
The port recentres native TVM bounds at X 923.493 and Y 94.253 before
that rotation, then lifts by 11.2 to keep the route above the tube.
The original C++ constructor uses scale 5 and Y −500 in the source view.

The prototype's unordered pickups and half/finish checks become ordered
sensors with gate 14 as finish. At 10 units/s hold forward until the first
gate, then add left. This profile alone disables bank and assigns
22.5°/s of world-Y yaw to the roll input. The optional `yawRateDegrees`
defaults to zero for older saved flights. The normal Studio document
persists these controls and sensors. The record stays in the browser.
