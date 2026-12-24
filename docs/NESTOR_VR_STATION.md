# Nestor VR — the station (`station.html`)

The AgentX homelab, live, in WebXR on the Meta Quest with bare hands. This file describes the
station **as it is on 2026-12-24** (production `d286dd8`, PR #323). History is in `progress.md`
(search "Nestor VR") and in each PR; the execution record with every headset test lives in the
Claude Doc « Nestor VR — dossier d'exécution ».

## Where it runs

| Address | What it is |
|---|---|
| https://graphysx.specialblend.ca/station.html | Production (a push to `main` deploys). No Core data: halos grey, no satellites, unless `?demo=1`. |
| https://192.168.2.99/station | Core relays the same bundle and redirects to `?live=core`: live data from Core's routes on the same origin. |
| `npx vite preview --port 4173` then `/station.html` | Local build, for smokes and captures. |

Page parameters: `?view=station` (start at the fleet), `?intro=0` (no entry flight), `?demo=1`
(fixed demo orbits, GPUs and the 23 Dec host inventory, labelled « Démo »), `?live=core` (poll
Core every 10 s), `?at=<ISO>` (frozen scene time for the sky), `?iss=0` (no ISS fetch).

## Ownership

- **GraphysX-Web (Claude):** everything under `src/station/`, `station.html`,
  `scripts/smoke-station.mjs`, `test/station.test.mjs`, `public/assets/station/`.
- **AgentX / Core (Codex):** the routes below, the relay of `station.html` and of its assets
  (static allow-list in `core/surfaces/diskx/station.js`), the jobs and their schedules.
- Another Claude session also works on the station; check open PRs and `git log` before editing.

## Core contracts consumed (polled every 10 s with `?live=core`)

| Route | Contract | Feeds |
|---|---|---|
| `/api/nerve-center/ecosystem/live` | `agentx.ecosystem-live/v2` (41 nodes) | Halos of stations, pods and network kit |
| `/api/nerve-center/inference/gpu-status` | GPU telemetry | Reactors (speed = load, colour = heat, gauge = VRAM) |
| `/api/nerve-center/orbits/live` | `agentx.orbit-live/v1` | Satellites (one per job) on the fleet clock |
| `/api/nerve-center/inventory/live` | `agentx.host-inventory/v1` — **not served yet** | District pods, one per stack. Spec: [station-host-inventory.md](station-host-inventory.md) |
| `/api/station/clouds/meta`, `/api/station/clouds` | dated cloud map | Earth's clouds (fixed 4K map otherwise) |
| `/api/data-toolbox/live-data/satellites/latest` | ISS TLE | The real ISS on its real orbit |
| `/owner/work/data/dock` | work-cockpit `dock` block (AgentX V3D-A1) | The dock and the table's ribbon; `{ state: "unavailable" }` is silence |

Every reading is refused whole when it does not fit its contract; nothing absent is shown healthy.

## The scene

- **Sky** (`sky.ts`, `celestial.ts`, `sun-position.ts`): 63 real named stars, constellations,
  planets, the NASA SVS 2020 Milky Way (4K) turned with the stars and centred on the eye.
- **Earth** (`earth.ts`): NASA Blue Marble December 8K day, Black Marble 2016 4K night lights
  (recovered SBQC maps as fallback), clouds, home marker, real sun. **Moon** 4K NASA (`moon-4k.jpg`).
  **ISS** (`iss.ts`): orbit, ground track with 10-minute marks when selected.
- **Fleet** (`station-model.ts`): one station per machine — UGFrank (cube crown, centre), UGAlien
  (diamond, observer's right), UGBrutal (collar, observer's left); one reactor per GPU, solar
  wings leaning to the sun, names on the hulls. The fleet faces open sky (`clearFacing` in
  `station-nav.ts`): seen face on, Earth and Moon stay to the sides.
- **Network = the fleet's wiring** (PR #323), inside the great clock, under the stations: dish
  (Internet) → Fizz router → Pi-hole → Deco borne 1, whose switch cables UGBrutal's foot, the
  PS5 and the Sony TV; borne 1 ↔ borne 2 (mesh, dotted arc); borne 2's switch cables UGFrank,
  UGAlien, OctoPi and UGSmall. Wi-Fi swells as rings from each borne; Wi-Fi Pis drift round
  borne 2; spares are wireframes by the dish. Topology given by Yanik on 22 Dec.
- **Districts**: near a machine, its pods open round it — the map's services, or Core's inventory
  stacks when served (VMs as tetrahedra; devX is a pod of UGBrutal). Fiche per pod.
- **Fleet clock** (`satellites.ts`, `station-data.ts`): every job is a satellite on one ring per
  cadence band (only used rings drawn), lanes slightly tilted, moving forward only toward its next
  run; a run lights it (glow) and flashes; « En attente de confirmation » while Core has not yet
  listed a due run; a pale dashed ring = passes skipped since the last run; real local time and
  date over the noon hand.

## The dock and the table (vues 3D, lots V3D-C1 to C5)

Design and lots: agentx-home `backlog/architecture/2026-12-21-vues-3d/`. Files: `dock-data.ts`
(contract, live state, sentence, ribbon, cards), `dock-demo.ts`, `dock-model.ts`, `dock-twin.ts`
(DOM twin and keys), `station-table.ts`; tests in `test/dock.test.mjs`.

- **The dock** is moored beyond UGAlien, outside the great clock, drawn 1.6 times the stations'
  scale. Queued piles by epic (count written, log height, one instanced mesh each); one arm per
  executor slot; **the sas**, the only place where containers stand alone, holding exactly the
  tasks whose Core `nextAction` has `attention` and `actor: "human"` (review: amber, magnifier;
  blocked: red, hatched, hand); the archive shelf; the deliveries as stars; heavy-work tankers
  toward UGAlien's reactors, "×N" per convoy, amber when the operator must act. Silent source: grey,
  wireframe, "Données de 14 h 05". Beyond 15 m only its sign reads ("4 t'attendent").
- **The table** stands at the seat: the dock and the station as maquettes, the house and the city
  announced « à venir », the ribbon of action on its front edge (the sas's first seven, verb,
  object, age). Pinch a maquette to lift it, pull it toward you to dive; on a screen `1`–`4`
  lift, `Entrée` dives. On a screen the table is the default view and the ribbon is an HTML list.
- **On a screen** the DOM twin (top right) lists every object as a button: `Tab`, `Entrée` (the
  fiche as text, « Ouvrir dans Core »), `Échap`, arrows, `+`/`−`, `R` (ribbon), `?`. The summary
  sentence is a polite live region, at most once a minute. `?motion=reduced` or the system
  preference stops pulses and rotations.
- API: `setDockState()`, `focusDock()`, `openDockItem(id)`, `focusDockItem(id)`, `focusRibbon()`,
  `setReducedMotion()`, `dockTargets()`, `pinch(origin, direction)`, `liftModel()`,
  `diveModel()`, `tableTargets()`; `state().dock` and `state().table`.
- Never from the headset: merge, deploy, protected changes. The fiche shows Core's path only.

## Interaction (hands; controllers and keyboard also work)

| Gesture | Effect |
|---|---|
| Pinch without moving, on an object | Its fiche (card facing the eye) |
| One hand, pinch and slide (near the fleet) | Move the world on every axis: sideways, up-down, pull/push = forward/back; scales with distance, max 3 fleet spans |
| Two hands, twist or slide | Turn around the subject |
| Two hands, spread or close | Zoom |
| One hand, away from the fleet | Turn around what is looked at (Earth, ISS) |
| Grab an object and pull | Brings it closer (reframes on it) |
| Palm toward the eyes, still, 0.25 s | Meta system gesture (not a pinch) |

Wrist panel (right hand reach, `PANEL_AT (0.44, -0.26, -0.3)`): ← Retour · Station · Terre ·
Légende · Aide. Fingertip poke; a halo grows as the finger nears, green on press. « Aide » shows
the gestures above. The seat on the Moon is the starting view; « Retour » walks back to it.

API for tests and desktop: `window.graphysxStation` (`state()`, `dive()`, `surface()`, `back()`,
`orbit()`, `zoom()`, `move(right, up, forward)`, `openModule(id)`, `openSatellite(id)`, `help()`,
`legend()`, `setOrbitState()`, `setHostInventory()`, …).

## Verification

- `npx tsc --noEmit` · `npx eslint src/station` · `node --test test/station.test.mjs test/dock.test.mjs`.
- `npm run build`, `npx vite preview --port 4173`, then
  `node scripts/with-verify-lock.mjs -- node scripts/smoke-station.mjs` (screenshots in
  `output/smoke/`; look at them). Never weaken an assertion; change one only for a deliberate
  design change and say so in the PR.
- GitHub runs typecheck/build/Node checks only. The headset is the acceptance.

## Waiting on Codex (Core)

1. Serve `agentx.host-inventory/v1` at `/api/nerve-center/inventory/live` (spec in this folder).
2. Relay the new assets in `core/surfaces/diskx/station.js`: `milky-way-4k.jpg`,
   `earth-day-8k.jpg`, `earth-night-4k.jpg`, `moon-4k.jpg` (until then Core's page falls back).
3. Core lists a run about 1 min after moving `nextRunAt` (the satellite shows « en attente »).
4. devX's host collector reported offline while the machine answers; Activité Codex dead since 8 Dec.
5. Traffic data between machines (for shuttles) and timers (for an AgentX timer) do not exist yet.

## Open after the 23 Dec headset feedback (to confirm at the next test)

- One-hand move vs two-hand slide for strafing (one hand chosen; Yanik "open to recommendations").
- Network as structure, small devices hung on their switch: chosen without Yanik's answer.
- 8K Earth memory on the Quest (drop to 6K if loading or frame rate suffers).
- Wrist panel height and distance, halo feedback.
- Roadmap left: traffic shuttles, AgentX timer (both need Core data).

`src/station/star-field.ts`: its fake star field is no longer drawn since PR #292 (the real sky
replaced it); only its `seededRandom` is still used, by `celestial.ts`.
