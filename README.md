# GraphysX Web

GraphysX Web is a browser-native **3D + physics world studio that humans and AI agents
author through one shared runtime**. A person builds and plays in a visual World Editor;
an agent builds and inspects the same world through `window.__GRAPHYSX__` and a
discoverable tool bridge.

Live application: <https://graphysx.specialblend.ca>

**Native small-game behaviors:** Games/Archives → Petits jeux (`?app=native-games`) exposes
eight C++/C#/Unity profiles with source-specific rules, HUD and saved cameras. Play Suzanne's
two-ring goal, continuous lap sessions and the original molecule grids, then edit/save the
same document in Studio. See [source evidence, adapters and remaining work](docs/NATIVE_GAMEPLAY_REVIVAL.md).

**Simple Studio and My creations:** edit objects, name/save a scene and find existing local
scenes or drafts from one library. Advanced tools remain in Complete mode; JSON import/export
keeps a portable backup. See the [Studio and personal scenes guide](docs/STUDIO_AND_MY_CREATIONS.md).

**Recovered TV3D effects:** Archives → Effets TV3D (`?app=native-particles`) exposes 17 TVPJ
documents and 17 distinct decoded TVP variants, with 64 source emitters, 13 original DDS
pixel decodes and the emitter study's original JPEG. Inspect emitter-key animation, choose
three explicitly identified texture reconstructions, then edit/save the same scene in Studio.
See the [emitter study and texture research](docs/EMITTER_ANIMATION_REVIVAL.md) and the
[source, fidelity and verification guide](docs/NATIVE_PARTICLES_REVIVAL.md).

> **Status: v1 met, deployed.** The site opens into the platform showroom; a human and
> an agent edit the same live scene through one runtime; a game rebuilt on-platform plays
> to a win. The archive host has retired; converted scenes and assets remain in the shared
> runtime. What the product is: **[PRODUCT_SPEC.md](PRODUCT_SPEC.md)**. Where it stands
> and what's next: **[HANDOFF.md](HANDOFF.md)**. **[ROADMAP.md](ROADMAP.md)** preserves
> the historical plan; its old unchecked items are not the current backlog.
>
> **Live Sessions, leaderboards and shared ghosts are deployed** — but a visitor can only
> use them when a scene store is reachable from the browser. The build probes one only when
> `VITE_GRAPHYSX_STORE_URL` is set (or `?store=` is passed), so the default deploy stays
> storeless and silent. To turn them on:
> **[docs/DEPLOYING_THE_STORE.md](docs/DEPLOYING_THE_STORE.md)**, then
> `npm run store:preflight -- --url <store>`.
>
> **Current product direction: a lean platform and KidX First Drive.** Open KidX from the
> welcome card or `?app=ev3-lab` to build and run a six-block program through the same steering
> API used by a human or agent. Real EV3 execution and qualification on the Linux Mint
> touchscreen PC remain to be completed on the target hardware. That PC replaces the earlier
> Raspberry Pi target. See **[HANDOFF.md](HANDOFF.md)** and the
> **[Linux Mint touchscreen guide](docs/LINUX_MINT_TOUCH.md)**.
>
> **In the current source:** First Drive's **Programmes** button saves named block sequences in
> this browser. Build a program, open Programmes, enter a name and save. After reloading, open
> Programmes and select a saved name; **Lancer** uses the same simulator. Editing an opened program
> enables **Mettre à jour**; entering another name saves a copy. Browser data clearing
> removes this library. Programs are not synced to a scene store or another device.
>
> First Drive now uses detailed LDraw EV3 parts in a wheeled robot on a dedicated work mat, with a
> stable camera and touch controls styled around the brick's LCD and programming blocks.
> The teaching chassis is assembled locally; see **[KidX visuals](docs/KIDX_VISUALS.md)** for sources.
> **Atelier** now opens eleven French missions, a searchable library of 138 LEGO notices,
> animated per-piece TRACK3R/SPIK3R guides and an 8:24 gear demonstration. **Laboratoire +**
> adds motor speed, loops, sensor conditions and physical pause/step. Nestor can demonstrate
> build steps in French; two screens can share a local build room. The other models have PDF guidance.
> Open `?app=ev3-lab&view=atelier`; **[KidX workshop](docs/KIDX_WORKSHOP.md)** documents
> the local PDF cache/server, CAD provenance, current coverage and verification.
>
> The retained AgentX showroom is a 3D hub where Nestor
> demonstrates Build, Play, and Explore through attributed scene commands whose results remain
> editable. Shipped so far: live sessions with a server-authoritative mission director; a
> co-authoring queue where Nestor **proposes** and a human accepts, discards, or takes
> individual lines out before anything touches the scene; guided tours that move the camera and
> highlight entities without changing the document by a byte; and an agent that drives a BallZ
> course through the same `api.steer` calls a keyboard produces, then hands its trajectory over
> as the ghost you race. A model provider can compose those proposals instead of Nestor — the
> adapter ships, no provider is configured by default, and **none is required**: with nothing
> set the page makes no request at all. Free-text requests remain a future capability;
> Center expansion is deferred. Capability history and remaining limitations:
> **[docs/AGENTX_ROADMAP.md](docs/AGENTX_ROADMAP.md)**.

The complete historical source and restoration record lives in the workshop repo,
[WindriderQc/GraphysX](https://github.com/WindriderQc/GraphysX). That repo is local-dev
only; this one is the deployable product.

## Run it

The front door separates **Créations**, **Jouer**, **Studio**, **Ateliers** and
**Archives & labo**. The galleries keep current creations, archive revivals and prototypes
in separate collections, with scoped search and favorites. The optional discovery ride
visits the real DNA, physics and flocking systems; manual camera input interrupts it.

The [revival and UX audit](docs/REVIVAL_AND_UX.md) compares the original C++/C# projects,
the first web revival and the current product, and records remaining recovery work.
The [current revival tracker](docs/REVIVAL_STATUS.md) links discoveries, unresolved research,
source hashes, product destinations and validation evidence. Playground (`?app=playground`)
and Dominus (`?app=dominus`) use the same editable world and Studio as current creations.
BallZ18 (`?app=ballz18`) restores the original Level01 circuit, FBX cage, seven-point
BallAI torque pilot and source countdown sounds, with a disclosed three-lap challenge
and full Studio/save/reopen support. See [BallZ18 recovery](docs/BALLZ18_REVIVAL.md).
MyWorld, MyWorld Copy and TestWorld (`?app=xml-worlds`) preserve all 19 original XML
records, native pivots/units and explicit source-table/C++ interpretations. See the
[XML worlds recovery](docs/XML_WORLDS_REVIVAL.md) for provenance and unresolved references.
BallZ tracks (`?app=tracks`) add seven original TVM studies, the two distinct Slide1 revisions
and an explicitly modern physics drop. The [54-record reconciliation](docs/REVIVAL_CENSUS.md)
distinguishes current destinations from retained sources, incomplete games and remaining fidelity.
Blender Level1 (`?app=blender-level1`) and the seven-point flight path (`?app=spline-flight`)
now have source-backed visits and full Studio handoff. See the [prototype recovery](docs/PROTOTYPES_REVIVAL.md)
for evaluated geometry, recovered controller intent and the remaining native-engine differences.
The [Input and Device Lab](docs/REVIVAL_DEVICE_LAB.md) (`?app=device-lab`) restores five
simulation profiles, the live input monitor and a current editable bench snapshot for Studio.
Native command evidence and synthetic responses remain separate; no hardware is accessed.
The lab also offers the original Unity **SerialComm** and **ArduinoCtrl** compositions,
with their native primitives, poses, camera views and simulated input bindings. Each opens
an editable visual snapshot in Studio. See [Unity device scenes](docs/UNITY_DEVICE_SCENES.md).
The [complete UI/UX review](docs/UI_UX_REVIEW.md) maps visitor intentions to destinations,
documents the November navigation polish and Maison visit, and orders the remaining work.
It is **not a deletion clearance** for the historical repository.

Archives now opens the complete Maison/Cuisine visit, Unity Arena, Common Room,
CubX notes, the CubZ mechanical menu, its distinct [Atmel welcome](docs/CUBX_ATMEL.md),
controllable FlightX and the native physics intro. Earlier TVA studies remain in Lab.
Maison (`?app=maison`) offers day/night lighting, three views per native composition and an
interruptible camera tour. Open its full document in the Studio to save/export a variant;
the original source explorer remains at `?app=maison&view=source`.
Their panels distinguish source geometry/behavior from adapted presentation and missing
features. These worlds use the same Studio, world API and pause/step clock as current work.

FlightX loads its [original TVM airplane and pipe](docs/FLIGHTX_REVIVAL.md), with six
source textures, Atmel/2011 poses and SDK-informed forward flight. Open `?app=flightx`
for [four modern training forms](docs/FLIGHTX_MODES.md): free flight, ordered gates,
timed looping and three laps, with local records and a Studio handoff. The original
source workbench remains at `?app=flightx&view=source`.

Use Node.js 22 (the CI version). The browser product needs no database, model provider,
hardware or scene-store service to start:

```bash
npm ci
npm run dev
```

Vite serves the app at `http://localhost:4173`; read its printed URL if the port is busy.
KidX is on the welcome card and at `?app=ev3-lab`. The preview workshop is dev-only at
`?host=previews`. The editor, games and advanced controls use the same product runtime.

| Need | Command | Scope |
| --- | --- | --- |
| Fast development check | `npm run check` | Typecheck and Node unit tests; no browser or service. |
| Lint | `npm run lint` | Type-aware product lint and syntax checks for server/tooling. |
| Production build | `npm run build` | Writes this checkout's `dist/`; does not publish it. |
| Inspect that build | `npm run preview` | Serves `dist/` locally; read the printed URL. |
| Platform / application tests | `npm run verify:core` / `npm run verify:apps` | Selected tiers; useful during development, not a full release gate. |
| Complete local regression | `npm run verify -- --wait` | Unit tests, typecheck, lint, build, physics probes and all registered smokes. Waits for the machine lock. |
| Optional scene store | `npm run serve:scenes` | Listens on loopback port 8788; stores scenes and related data under `.graphysx-store/` by default. |
| Current API/test counts | `npm run counts` | Reads the bridge and verification manifest. |

`npm run verify -- --help` explains tier selection, checking an existing build and checking
an external URL. Partial checks report their scope. Browser checks need Chromium installed
once with `npx playwright install chromium`. See [test/README.md](test/README.md) for the
fast-test boundary and [CLAUDE.md](CLAUDE.md) before running expensive checks alongside
another session.

GitHub runs static checks and affected Node contracts on one machine, without a 3D browser.
Visual journeys run locally; CI lists the affected local checks separately. After activation,
an HTTP check verifies the release SHA and exact built HTML/JavaScript/CSS, preserving rollback
on delivery failure. Documentation and Node tooling do not trigger a site deployment. See
[release verification](docs/CI_PERFORMANCE.md) for scope and local commands.

The store is optional. A browser can explicitly select it with `?store=http://localhost:8788`;
production configuration and write credentials belong in
[docs/DEPLOYING_THE_STORE.md](docs/DEPLOYING_THE_STORE.md), not the client bundle.
Preserve `.graphysx-store/`: it is user content, not disposable build output.

## Where to change things

| Area | Entry point |
| --- | --- |
| Routes and application composition | `src/main.ts` |
| Renderer and shared frame loop | `src/platform-host.ts` |
| Opt-in VR workshop and reusable hands/controllers | `?app=vr-lab`, `src/vr-lab-app.ts`, `src/xr/`; see [VR foundation](docs/VR_FOUNDATION.md) |
| Scene vocabulary, simulation and agent API | `src/agent-world-runtime.ts`, `src/agent-world-api.ts` |
| Human editor and shared styling | `src/platform-editor.ts`, `src/platform-theme.ts` |
| KidX programs and controls | `src/ev3-first-program.ts`, `src/ev3-program-library.ts`, `src/ev3-mission-strip.ts` |
| DiskX (AgentX Data disks as a 3D city) | `src/diskx-app.ts`, `src/diskx-data.ts`; see [docs/DISKX.md](docs/DISKX.md) |
| The connected house (AgentX ecosystem in 3D, toured by Nestor) | `src/ecosystem-app.ts`, `src/ecosystem-data.ts`, `src/ecosystem-tour.ts`; see [docs/ECOSYSTEM_VIEW.md](docs/ECOSYSTEM_VIEW.md) |
| NetX (AgentX Data LAN inventory as a neighbourhood around the router, read-only) | `src/netx-app.ts`, `src/netx-data.ts`, `src/netx-scene.ts`; see [docs/NETX.md](docs/NETX.md) |
| The Clawblox island (Clawblox stays the authority; GraphysX renders its live or replay spectator stream) | `src/island-app.ts`, `src/island-feed.ts`; see [docs/ISLAND_VIEW.md](docs/ISLAND_VIEW.md) |
| Persistence, media and collaboration | `server/scene-store.mjs` and its imported `server/` modules |
| Verification coverage | `scripts/verify-manifest.mjs`; `scripts/verify.mjs` executes it |
| Ballsy (family race, volcano and optional giant) | `ballsy.html`, `ballsy-giant.html`; [roadmap](docs/BALLSY_ROADMAP.md), [volcanic diorama and rendering limits](docs/BALLSY_ART.md), [controls and test limits](docs/BALLSY_VOLCANO.md); [prepare the TV/controllers and Quest playtest](docs/BALLSY_PLAYTEST.md) |
| Ballsy and shared VR integration | Games shelf → Ballsy; [durable same-origin relay](docs/BALLSY_PUBLIC_RELAY.md), [camera and finish reception](docs/BALLSY_CAMERA_FINISH_QA.md), [hands, controller balloons and headset limits](docs/BALLSY_SHARED_VR.md); `Jouer-Ballsy-VR.cmd` remains a local preview |
| Cyber Race 1992 (standalone page at /cyber-race.html, listed on the Games shelf) | `cyber-race.html`, `src/cyber-race/`; see [docs/CYBER_RACE.md](docs/CYBER_RACE.md) |
| Slime lab (standalone WebXR page at /slime-lab.html, hands only: throw glowing slime by hand or with a slingshot; a blob on the gong starts a night of three timed rounds of marmots, and each marmot hit lights a mushroom on the hill that the device keeps from one night to the next; not linked from a shelf yet) | `slime-lab.html`, `src/slime-lab/`; see [docs/SLIME_LAB.md](docs/SLIME_LAB.md), and [docs/SLIME_GAME_DESIGN.md](docs/SLIME_GAME_DESIGN.md) for the game it is becoming |
| Slime et Marmottes (standalone WebXR page at /slime-et-marmottes.html, hands only: the game built on the slime lab's modules; no menu, the player arrives already throwing slime, the golden gong starts the next night of a season of seven, seven moon stones at the foot of the slab show each night's moons and play a night again when slime lands on one, the first night's first marmot waits to be hit, each of the six other nights has something of its own (twins, mist, wind, shy ones, colours asked for, the Doyenne's farewell) and a first night played through earns a third pot; the device keeps the season; not linked from a shelf yet) | `slime-et-marmottes.html`, `src/slime-lab/` (`season.ts`, `traits.ts`, `clearing.ts`, `stones.ts`, `writing.ts`); see [docs/SLIME_GAME.md](docs/SLIME_GAME.md) |
| Math Lab without an assistant (standalone page at /math-lab.html, listed on the Browse shelf): type the blocks Nestor writes, see the Math Game picture | `math-lab.html`, `src/math-block.ts`, `src/math-lab-page.ts`; see [docs/MATH_LAB_PAGE.md](docs/MATH_LAB_PAGE.md) |

Read [PRODUCT_SPEC.md](PRODUCT_SPEC.md) for the product contract and
[HANDOFF.md](HANDOFF.md) for current priorities and constraints. Search `progress.md` only
when you need the evidence behind a specific decision. [CLAUDE.md](CLAUDE.md) covers
concurrent work, validation, delivery and cleanup.

## Agent interaction

The running application exposes `window.__GRAPHYSX_AGENT_BRIDGE__`. See
[AGENT_WORLD_API.md](AGENT_WORLD_API.md) for the protocol, and use the Playwright stdio
adapter for an external agent:

```bash
npm run agent:manifest -- --url https://graphysx.specialblend.ca/
npm run agent:stdio -- --url https://graphysx.specialblend.ca/
```

## Stewardship model

- **`GraphysX`** is the provenance archive and restoration workshop (local dev only).
- **`GraphysX-Web`** is the clean browser product and deployment source.
- **SBQC** catalogs and launches GraphysX Web as an external app; it does not rebuild or
  vendor it.
- Pushes to `main` run the full CI gate before deployment. The production workflow ships
  static assets and the separate scene-store payload, verifies the activated release and
  rolls back failed activation. A local commit or green local gate is not a deployment.
- LAN staging is optional and manually triggered, with its own self-hosted runner and
  persistent release server. It is not part of `npm run dev` or automatic on branch pushes.
  Setup: [ops/README-staging.md](ops/README-staging.md).

See [PRODUCT_SPEC.md](PRODUCT_SPEC.md) for the product definition, the in/out surface,
the archive→app pipeline, and open decisions.
