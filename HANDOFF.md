# GraphysX Web — session handoff

Orientation for whoever picks this up next.

**This file describes the system as it is now.** It is rewritten, not appended to. The history
— what was tried, what broke, what was struck through and when — lives in `progress.md`, which
is append-only and is where you should look for *why* something is the way it is. That split is
deliberate: this file spent months accumulating strikethroughs and a closing section that began
by explaining which of its earlier sections to disregard, and three of its open items turned
out to have been fixed while still listed.

Read `PRODUCT_SPEC.md` §8.1 (the honest status table) for what ships versus what §8 describes
as the v1 target. Read `CLAUDE.md` for the short list of rules that exist because breaking them
cost real sessions real hours.

## Nestor VR station (state 2026-12-24)

`station.html` — the AgentX homelab live in WebXR on the Quest, hand-driven: real sky, Earth, Moon
and ISS; one station per machine with GPU reactors; the network wired inside the fleet; every job
a satellite on the fleet clock; districts of pods per machine. Production `673310f` (PR #333),
Core `5b1eaa83`.
**Read [docs/NESTOR_VR_STATION.md](docs/NESTOR_VR_STATION.md) before touching `src/station/`**:
addresses, Core contracts, gestures, verification, what is open on the Core side (host inventory
route) and after the last headset feedback. The host inventory contract GraphysX
asked Core for: [docs/station-host-inventory.md](docs/station-host-inventory.md).

## Current state (publication checked 2026-10-25)

**Publication observed on 2026-10-25 is `237f474`**, deployed by
[run 40230465312](https://github.com/WindriderQc/GraphysX-Web/actions/runs/40230465312);
public `release.json` confirms that SHA. PR 52 adds DiskX report correlation, safe presentation
link replacement and embed cleanup. Its branch passed typecheck/lint, 640 unit tests with one
existing skip, the three focused DiskX browser checks and a composed Core presentation journey.
That local journey used synthetic domain data and the branch bundle; it does not receive a
live Nestor conversation, the final published bundle or the whole-product WebGL gate. The
September/October release list below is historical, not an inventory of every later change.

**What shipped between 2026-09-14 and 2026-10-10** (eight PRs, five direct commits; the
section below this one is the September release they build on):

- **`<llmx-face>`, the docked mask** (PR 26, 2026-09-25). The voxel mask as one self-contained
  ES module, `dist/embed/llmx-face.js`, built by `vite.face.config.ts` on every `vite build`
  and served at `/embed/llmx-face.js`. AgentX Household relays it from its own origin for the
  Super Dad and Famille avatar docks and drives it with `agentx.presence.v1`.
  Contract: [LLMX_FACE_EMBED.md](docs/LLMX_FACE_EMBED.md).
- **Eyes open at `mobile`, framing from measured size** (PR 27). At the mobile density the lids
  covered the whole iris, so every mobile-capped device showed a mask whose eyes never opened;
  `llmx-face-eyes-open` now asserts at least half the iris visible at every level.
- **Math pictures beside the mask** (PR 28) and **paced to Nestor's sentence** (PR 30):
  `agentx.math-scene.v1`, counting to 100 in rods of ten and additions to 20 with regrouping,
  look-only, refused whole when out of bounds, each with an applied/rejected receipt event.
- **`<llmx-stage>`** (PR 31, 2026-09-27). The same picture on its own for Household's Images
  zone; same bundle, same contract, plus `llmx-scene-complete`. It runs its own
  `requestAnimationFrame` because it lives outside the product world; a host showing both
  elements runs two loops. That is the embed's exception to the one-loop rule, not a precedent.
- **Nestor stays alert through host waits** (`7c9ade9`, 2026-10-08). Older Household docks send
  `sleeping` while an inference host is busy, so `sleeping` now keeps calm open eyes.
- **Impreza livery orientation** (PR 32). A payload material may set `textureFlipY: false`;
  only the Impreza's `ChassisSTi` map uses it, recorded as INFERRED. The vendor script's
  `src/legacy` path was repaired so it runs again.
- **Cheek shelves removed** (PR 33, Codex): the mask regenerated at all three densities.
- **Direct `main` commits, 2026-10-09**: `smoke-model-recentre` guards world-space recentring at
  every fit size; the live-sessions smoke uses the supported SwANGLE renderer; BallZ/spiral
  smokes keep collected rings hidden on reentry; return destinations are named after the real
  target instead of a generic "back" (`b04119c`).

**Open, in the order that adds the most:**

1. **KidX Nestor voice is integrated locally and parked.** `codex/kidx-voice-integration`
   (`57d4677`, Codex worktree `~/.codex/worktrees/kidx-voice-review/GraphysX-Web`) carries the
   optional Household Family voice/text panel, bounded workshop actions, a fixed server relay
   and the `kidx-voice` check. Its full local gate passed 93/93 with 599 unit tests. It is not
   pushed, has no PR, and no child, microphone, speaker or ugKid acceptance exists. It stays
   unmerged on purpose: its relay-with-server-held-credential pattern is one of three ways this
   product reaches AgentX, and the AgentX access work may change which one survives.
   [KIDX_VOICE_BRANCH.md](docs/KIDX_VOICE_BRANCH.md) records the branch, its AgentX
   touchpoints, the decisions it waits on and how to merge it (three known conflicts).
2. **`<llmx-stage>` acceptance** (AgentX archive issue 131). v1 shipped on both sides on
   2026-09-25 and the receipt is stored on the family turn (AgentX PR 133). Remaining: the
   owner's acceptance on `/panel` and on the kids' device.
3. **The dock's presence contract is underspecified.** Household sends phase, level, brightness,
   token rate and tool pulses, not the tool name, confirmation requests, or whether `sleeping`
   means inactivity or GPU queueing. A click-to-open activity/commands panel belongs to a future
   host contract. The consumer config still advertises `presence: false`.
4. **KidX hardware**: chassis direction/calibration, USB unplug, host power loss and stopping
   latency remain unqualified (see the 2026-08-13 baseline list below; do not repeat bench checks).
5. **AgentX Center leftovers, unchanged since August**: authored places (measure the current
   entity count on real hardware first), long coach courses blocked by living-system
   nondeterminism, the two-file split, HDRI sky curation. See
   [AGENTX_ROADMAP.md](docs/AGENTX_ROADMAP.md) "What is actually left". The free-text request
   surface shipped on 2026-10-25 (America/Toronto); what remains of it is the Core-served
   Center page, below.
6. **Nestor proposals from Core (2026-10-25, America/Toronto).** Owner decision: Core composes,
   GraphysX never carries a second brain or a hand-written copy of the API. GraphysX publishes
   `dist/embed/world-vocabulary.json` on every build (derived from the validator tables and the
   runtime catalogues, proven against the TypeScript unions by `test/world-vocabulary.test.mjs`);
   the welcome card has a request field that sends the sentence verbatim to the configured
   provider and shows a refusal as the provider's own words; AgentX `POST /api/graphysx/propose`
   renders its prompt from that file, validates the model's answer and replies `{ intent,
   commands }` or `{ ok: false, reason }`. Transport today is the dev server's bounded
   `/propose` relay (`GRAPHYSX_PROPOSE_URL`); the public deploy has no provider and says so.
   **Phase 2 delivered (2026-10-26, America/Toronto; PR 75 and AgentX 1111):** Core serves
   `/graphysx`, which frames the public Center and loads `<graphysx-center>`
   (`dist/embed/center-host.js`, relayed by Core like `diskx.js`); the framed Center takes the host
   page as its provider over `postMessage` (`src/center-bridge-protocol.ts`, one definition for
   both ends), and Nestor's tool `propose_world_change` pushes a composed proposal into the page
   as an inert card from `Nestor · Core` with a receipt back. **The decision report
   (`claude/nestor-push-outcome`):** when the person applies or discards a pushed card the Center
   sends `push-outcome` under Core's push id (accepted at revision N with the commit id, or
   discarded, stale, rejected), the host relays it to `/center/receipts`, Core keeps the last 64
   and the read-only tool `world_proposal_status` answers it. Proof: `smoke-nestor-push` (tier
   `core`), `test/coauthor-host-bridge.test.mjs`, AgentX `center.test.js`. Still to set for the
   production page: `VITE_GRAPHYSX_HOST_ORIGINS` in the GraphysX build and `GRAPHYSX_CENTER_URL`
   in Core's config. Read [NESTOR_PROPOSALS.md](docs/NESTOR_PROPOSALS.md) for the design, the
   rejected channels and the evidence. **Seen on screen on 2026-10-25:** the dev server with `?propose=/propose`, the Core
   surface mounted in a loopback harness with inference on the live Core router (Qwen3.8 27B,
   ~17 s per composition): the lake-and-birds request became a 3-command card (water, flock,
   set-environment), Apply gave `commit-0001` by `nestor`, the editor outliner listed both
   entities, a scene-store PUT and `?scene=` reload found them; an impossible request came back
   as the model's own French refusal in the card. Captures in
   `output/visual-receipts-20261025/nestor-request-core-*.jpg` (ignored, local). The earlier
   headless-click caveat was traced to welcome controls covering the physics stage, including
   on the previous main build. Treat this as a layout regression, not machine acceptance:
   retain real-pointer and movement assertions. The welcome revision also follows the owner's
   open-landscape/CubX direction; current delivery evidence belongs to PR 69.

**Generative geometry (2026-10-26).** Inline indexed meshes, normals, UVs and RGBA textures
are available through the ordinary scene commands. Optional `meshBuild` recipes construct
extrusions, revolutions and sweeps; `meshEdits` and `pixelEdits` refine fixed ranges without
replacing untouched data. One unchecked option shares at most 16 KiB of one mesh for a single
typed request. Revision-bound review, history, persistence and live authority remain canonical.
[GENERATIVE_MESH.md](docs/GENERATIVE_MESH.md) records the contract and separate browser/model
acceptance; native receipts remain outside Git. LEGO rendering stability is resumed; family voice stays discussion.

**Ecosystem seams.** AgentX owns canonical conversations, memory, domain data, permissions,
tools and execution. Nestor explains and requests a presentation. GraphysX owns the visual
document, simulation, rendering, camera and graphical interaction. A graphical applied
receipt never proves that a file moved or a physical device acted. Runtime adapters consume
the [shared AgentX capabilities](https://github.com/WindriderQc/AgentX/blob/main/docs/SHARED_AGENT_CAPABILITIES.md).

| Consumer | Transport and authority | Contract and reception |
|---|---|---|
| DISKX in Nestor | Private Core `/diskx`; Core relays the published module on its own origin; bounded Data Toolbox GETs | [DISKX_EMBED.md](docs/DISKX_EMBED.md). AgentX PRs 1057/1071 reuse the same path. Report date and selected group correlate the Core snapshot and the view. Public standalone DiskX remains a demo without the Data relay. |
| Ecosystem tour in Nestor (not wired yet) | Public `?app=ecosystem&play=<stops>`; the map is data in the bundle, no backend call | [ECOSYSTEM_VIEW.md](docs/ECOSYSTEM_VIEW.md). Nestor composes the `play` list; the page plays it. Dated transcription of agentx-home `docs/ECOSYSTEM.md` (2026-10-25); live alerts, work queues and an embeddable element are the next steps, attached to the stable `eco-node:<id>` tags. |
| NetX (not wired in Nestor yet) | Public `?app=netx`; live only behind the GraphysX relay `/diskx-api/network/*` (three Data Toolbox GETs, no write); the public build opens the synthetic capture (TEST-NET-1, no real address) | [NETX.md](docs/NETX.md), design and AgentX-side gaps in [NETX_PROPOSAL.md](docs/NETX_PROPOSAL.md). Read-only v1 shipped 2026-10-26 (America/Toronto); naming from the 3D view, the alert guess on the device record and the IoT join wait on AgentX. |
| LLMx personal / Family | Public Forge links to Core `/llmx`; Core relays the sibling `llmx-room.js` module and its graphical assets. `server/llmx-target.mjs` maps the same-origin conversation/voice routes. | [LLMX_PUBLIC_CONNECTION.md](docs/LLMX_PUBLIC_CONNECTION.md). Core keeps the private gateway, cross-site POST guard and Family-device cookie; only the Family Forge/consumer is available on a pinned device. Public/Core scene libraries stay separate. Qualify the installed pair and native turn independently of fixture checks. |
| KidX voice branch | Dedicated server relay with a server-held Family credential; local branch described above | [KIDX_VOICE_BRANCH.md](docs/KIDX_VOICE_BRANCH.md), then that branch's `docs/KIDX_VOICE.md`; retain its bounded routes and Family context. It is not a generic proxy and is not installed by DiskX. |
| Household mask / math stage | Core relays `/embed/llmx-face.js`; presence and math presentation events flow into the element | [LLMX_FACE_EMBED.md](docs/LLMX_FACE_EMBED.md). Visual events convey presentation state, not business authorization. |
| Nestor proposals in the AgentX Center | Core `POST /api/graphysx/propose` composes from `/embed/world-vocabulary.json`. Core's `/graphysx` frames the Center and relays the published `/embed/center-host.js` (`<graphysx-center>`) from its own origin; the framed Center takes that page as its provider through `postMessage` once it says hello from an allowed origin (`VITE_GRAPHYSX_HOST_ORIGINS`), and Nestor's tool `propose_world_change` pushes a composed proposal down the same way; no key in the browser, no relay. The dev server keeps its bounded `/propose` relay (`GRAPHYSX_PROPOSE_URL`). | [NESTOR_PROPOSALS.md](docs/NESTOR_PROPOSALS.md). A provider proposes; a push is a card with its actor and revision, refusable line by line, refused whole while another waits; the card, the human gate, the attributed commit and undo stay in GraphysX, and the receipt tells Core what the page showed. The public deploy has no provider and composes the three demonstrations locally. |

Core network access controls remain independent of an owner-only tool selection, profile,
same origin or absence from `tools/list`. The module relayed under Core's origin is approved
code with that origin's access. Record its published revision and hash separately from the
Core revision. Share bounded contracts where useful; do not combine these powers behind a
universal client/proxy or introduce a fourth DiskX data path.

**Application capabilities and temporary effects.** Keep one frame loop per host; isolated
embeds and Cyber Race have their own canvases. When extracting the repeated application
opening code, expose only demonstrated capabilities: document API, framing, frame subscription,
picking and owned effects, including LLMx's required render pass. Do not impose an interface
that drops that pass. Reuse `reconcileTransientEntities` for temporary world entities; Three
effects and render passes retain explicit owners and cleanup. Avoid a universal transient
layer or a wholesale migration. Cyber Race stays isolated from shared-host imports.

Receive DiskX first through the existing Core route, then reuse the Math Teacher browser
evidence and receive the pedagogical journey with the children. Extract a shared capability
only when those uses show the duplication. A future 3D ecosystem map projects native service
identities and freshness; it does not need a new graph database or collector now.

Repository landmarks in older docs have moved: the `aiOPs` checkout named in
`docs/LLMX_CURRENT_HANDOFF.md` and `docs/KIDX_NESTOR_VOICE_SESSION.md` no longer exists
locally, Household lives in `WindriderQc/AgentX`, and the `GraphysX-Web-llmx-integration` /
`GraphysX-Web-llmx-verified` checkouts are gone (their worktree entries are prunable). The
AgentX pipeline carries no GraphysX task and its RAG corpus has no GraphysX document.

**Workstation hygiene found by the audit.** The `graphysx` MCP registration in `~/.claude.json`
pointed at the deleted integration checkout, which is why every session reported
`CONNECTION_CLOSED`; it was repointed to `codes/GraphysX-Web/tools/graphysx-mcp.mjs` on
2026-10-23 (the skill junctions had been repointed the same morning). No preview was running on
4207 or 4173. The main checkout sits on `codex/llmx-cheek-shelf-fix` with an uncommitted
`.claude/launch.json` entry (`llmx-polish`) aimed at the stale `llmx-forge` worktree;
`claude/llmx-face-forge` is 12 ahead / 123 behind `main` and unreviewed.

## LLMx production publication (2026-09-14)

**[LLMx is public](https://graphysx.specialblend.ca/?app=llmx)**, with an entry on the
home page. The product deployed on that date was `a46726440d82ccf388a381ed05e266985994fd74`
(production has since advanced; see the current state above);
[run34887332538](https://github.com/WindriderQc/GraphysX-Web/actions/runs/34887332538)
passed Node/build checks and exact HTTP acceptance. Public `release.json` confirms
the SHA after completion. Verification took **57s**, deployment **1m00s**.
GitHub launched no 3D browser; visual journeys now run locally.
User text now appears before reply headers arrive, including voice transcription,
with a waiting label. Completion keeps one row; failures and confirmed interruption
retain the phrase with a terminal label. All 574 hosted Node tests pass; the local
text journey and installed skill client pass, with inspected screenshots. The earlier
portrait halo fix and saved conversation restoration remain included.
Household1.58.11 retains automatic tool choice
and distinguishes failed replies from still-running work (AIOps PR627, all294
Household tests pass). New conversation was verified with real Qwen while keeping
the exact world and the older interrupted history.
See [CI_PERFORMANCE.md](docs/CI_PERFORMANCE.md).

This release integrates Claude's liner-only shadow (`e6c1e70`), sculpted face
lighting (`30bcb5a`) and the MCP reconnection change (`2a4f7be`). Local checks and
inspected desktop/mobile captures pass. The local 104-entity MCP world also
reconnected after the preview restart without reloading or losing its scene.

This integrates Claude's voxel face and reactions, native whole-world commands,
conditional maths, named environments and the existing Household/VoiX conversation.
The public browser reaches private AgentX directly at `agentx.specialblend.icu` on
the home LAN; AgentX is not exposed on the public VM. Browser saves belong to their
origin, so localhost worlds are preserved separately from the public site.

Read [LLMX_CURRENT_HANDOFF.md](docs/LLMX_CURRENT_HANDOFF.md) for current AgentX
release/acceptance, remaining model limits and local restart instructions. The isolated
`GraphysX-Web-llmx-verified` checkout holds the preview and delivery evidence; preserve
other sessions' worktrees and the dependency junction into the integration checkout.

The earlier KidX production features remain included: Atelier, simulation/CAD guides,
held-touch controls and the measured **Comprendre mon trajet** debrief. Historical
PR20/public KidX receipts remain in `progress.md` and the KidX delivery worktree.
Public browser checks do not create new physical ugKid, EV3 or microphone acceptance.
## Earlier physical acceptance (2026-09-11 ugKid / USB)

Read [the KidX continuation handoff](docs/KIDX_NEXT_SESSION.md) before editing. The isolated
`codex/kidx-integration` branch now combines maintenance `9d5d727`, driving corrections
`e77158b`, EV3 workbench `fa9e6d0`, and both tasks' documentation closeouts. The workbench
heading group carries the model and direction marker; the complete held-pointer lifecycle
correction is retained. The integration task's single full gate passed 58/58 without retries
on `0561dcd`, including 300 unit passes and one existing skip. This worktree branches from
that build as `codex/kidx-ugkid-acceptance`; its new USB tooling has separate targeted tests
and 303 Node unit passes (one skip). This does not change production.

The integration task's later mat fix `6df06f8` is now included here as `6a813bd`: only the
textured plane moves from y=.011 to .015, eliminating depth fighting at 320px. Its existing
targeted checks and inspected captures apply to the identical browser source now in this
branch. The full-gate receipt and the unchanged site on 4175 remain scoped to `0561dcd`.

The frozen `0561dcd` site is served on loopback 4175 through the restored reverse SSH tunnel.
Firefox's profile and saved `forward` program are retained. The owner confirms the controls
and explicitly confirms name copies/original preservation, list overflow scrolling and
Escape/focus restoration. Read
[ugKid acceptance](docs/KIDX_UGKID_ACCEPTANCE.md) for exact coverage and live-access receipts,
and [the USB adapter guide](docs/KIDX_EV3_USB.md) before any motor execution. The canonical
dirty `.gitignore` and foreign work remain untouched; rediscover listener owners before acting.

## Reliability follow-up (2026-09-10)

Local review corrections cover durable named saves, draft flushing before scene exits,
runtime-driven Pause state, authored-document exports, complete store-write validation,
atomic verification locking, strict showroom console checks, generated gate counts,
startup recovery and portrait KidX controls. KidX is reachable from the welcome card.
`server/scene-document.mjs` shares entity vocabulary, document shape and mission-rule
checks with the browser; `scripts/verify-manifest.mjs` is the gate inventory.

These changes require their own release evidence. The production receipts below describe the
August release, not automatic activation of this follow-up. See the latest `progress.md` entry
for validation. Hardware priorities below are unchanged; no EV3/Pi qualification is implied.

## KidX interactive workshop (current source, 2026-09-11)

Mission arrival now includes a French Nestor guide in `src/kidx-mission-guide.ts`:
actual next-button highlighting, block counts, scene landmarks, laboratory handoff,
automatic collapse on execution and context-sensitive reopening. Attempt tracking is explicit;
a physics frame during initialization cannot be mistaken for a child's completed attempt.
`smoke:kidx-guidance` covers this journey and compact reachability; both mission suites
check all eleven initial targets. The guide uses the existing shared frame loop and a
lightweight laboratory activity snapshot, without cloning the editor or reading sensors per frame.

The workshop and mission arrival guide are implemented and verified locally: all 63 repository
checks passed, with 310 passing unit tests and one intentional Windows skip. Receipt:
`output/kidx/verify-guidance.log`. The saved-program smoke used 8m57s of its unchanged
ten-minute deadline; the guidance journey used 6m15s. At that closeout, all nine guidance
source/test/config files matched `output/kidx/guidance-source-hashes.json`. The guide is recorded in
feature commit `10288a2`.
See `docs/KIDX_NEXT.md` for acceptance and `docs/KIDX_WORKSHOP.md` for current behavior:
reverse in both controls, independently animated CAD wheels, a regulated motor/sensor
language with nested blocks and physical pause/step, eleven missions, animated individual
construction pieces, local French Nestor scene commands, two-screen build handoffs,
achievements and a native 8:24 gear demonstration. All animation uses the shared host loop.

The simple program still accepts six blocks and preserves existing named saves; Backward is
its fifth block type. `Blocs avancés` opens the richer language and names its motors, sensors
and loops. `Arrêter le robot` is an immediate brake, disabled before a command and after
stopping; it preserves blocks, cancels paused programs too, and permits a fresh driving
gesture to resume. Entering `Piloter` brakes residual program momentum. The bottom
`Arrêt` button still adds a queued instruction. TRACK3R/SPIK3R retain batched
complete stages and load individual pieces only for the current demonstration. All 138 PDFs
remain available; other models still need source CAD assembly data before acquiring 3D guides.
Shared rooms use the local server, keep state in memory and disappear on restart. `KIDX_HOST`
can bind a private LAN IPv4 address; the default remains loopback. The application release is
authorized above; physical hardware operation remains separate. Final evidence and any remaining
limitations belong in `progress.md`.

The control-label follow-up passed the full 63-check gate in
`output/kidx/verify-control-clarity.log`. A final one-line brake on entering Drive was then
qualified by the expanded interactive browser journey, typecheck, focused lint/unit tests
and the game client on the final source. Receipts use `output/kidx/control-clarity-final-*`;
fingerprints are in `output/kidx/control-clarity-final-source-hashes.json`.

Child-facing French labels now use `Démarrer` for a complete program, `Exécuter un bloc`
for one step, and `Continuer` after a pause. Guidance, accessible names and construction
controls share the vocabulary documented in `docs/KIDX_WORKSHOP.md`. PDF return buttons
name their actual destination. Longer labels were inspected at 320/390px and desktop widths.
The final wording source passed all 63 repository checks, including the earlier Drive brake
follow-up: `output/kidx/verify-wording.log`. All fourteen source/test fingerprints match
`output/kidx/wording-source-hashes.json`; the named-program smoke passed in 8m54s with its
unchanged ten-minute deadline. The validated build is served by the local preview on 4177.

The six simple movement missions now offer `Comprendre mon trajet` after a program attempt.
`kidx-mission-trace.ts` records measured per-block positions, travel, heading changes and red
events; `kidx-mission-debrief.ts` presents a read-only top-down diagram, the real collision
footprint, block selection/scrubbing and three optional French coaching hints. Unexecuted
blocks have no invented path. Reports retain the last attempt through edits and clear on
new attempts, resets or manual driving; disposal removes the dialog. Advanced sensor/cargo
programs are outside this report's coverage. The dedicated browser journey and unit tests
cover these boundaries. Validation comprises 63 passing checks in `output/kidx/verify-debrief.log`
plus the corrected library smoke in `output/kidx/debrief-library-accepted.log`, on the same
product build. The full-run failure was an unscoped dialog test; the follow-up preserves all
assertions and passes in 9m40s of its unchanged ten-minute deadline (97%, limited headroom).
This is combined coverage of all 64 checks, not a single green full-gate receipt. The unit
suite has 315 passes and one intentional Windows skip. Final fingerprints:
`output/kidx/debrief-accepted-source-hashes.json`. The reviewed build is served locally on
4177. See `progress.md` for diagnostic history and `docs/KIDX_FAMILY_TRYOUT.md` for the owner's
proposed ten-minute child test; child and hardware acceptance remain pending.

The reviewed preview now also listens on the Windows host's LAN address:
`http://192.168.2.12:4177/?app=ev3-lab` for ugKid. The original loopback listener remains for
this Windows machine. Both serve `output/kidx/release`; use the LAN URL on both devices for
shared build rooms. This is a running local preview, not an installed startup service.

## KidX program library (current source, 2026-09-10)

KidX now wraps this strip in a French workshop: eleven movement exercises, 138 indexed
PDF notices, and TRACK3R/SPIK3R native assembly guides. `?app=ev3-lab&view=atelier`
opens the new sections; the default route still opens Premier trajet. See
`docs/KIDX_WORKSHOP.md` for actual coverage, local document serving, generated CAD and
license provenance. Only these two models have assembly geometry; the remaining PDFs
are read page by page. Current local validation is recorded in `progress.md`.

First Drive has a **Programs** disclosure above the eight simple play controls. Named
programs can be saved, opened after reload, explicitly updated, copied under another name and
deleted. Opening resets the attempt and heading, pauses the rover and preserves the existing
Run path. The library remains accessible on success so the child can save the winning program.
Unsaved blocks require an explicit replacement; duplicate names and stale updates are refused.

The versioned library is browser-local, under `graphysx:kidx:first-drive:programs:v1`; it stores
five supported block ids, one to six per program. Names are limited to 40 characters. No cloud,
store server or hardware is involved. A fresh page starts with an empty working program and
the saved list available through Programs. Storage errors leave current blocks and previous
data intact; malformed or future-version data is not overwritten. This is manual persistence,
not draft recovery, export/import or cross-device synchronization.

`test/ev3-programs.test.mjs` tests the store without a browser. The registered
`scripts/smoke-ev3-programs.mjs` covers save/reload/physical replay, editing/deletion protections,
failed storage, and touch/keyboard behavior at 320/390px portrait and 800/1280px landscape.
See `progress.md` for this change's validation; the August production receipt is separate.

## KidX EV3 visual workbench (current source, 2026-09-10)

First Drive now opens a dedicated workbench with detailed, licensed LDraw EV3 components
in an original wheeled chassis, a printed mat and loose-brick trays. The 3D construction
helper has no floor or wall geometry, allowing clear inspection from underneath.
The full lab remains a separate
starter with all seven construction families and missions. The camera no longer auto-orbits
and reframes on portrait resize. The existing heading anchor carries the complete visible
robot, so Left/Right now turn the chassis as well as its marker; disabled held controls also
clear their pressed appearance. Program semantics and the physical drive collider are unchanged.

Model source, release asset discovery and verification are documented in
`docs/KIDX_VISUALS.md`. See the latest progress entry for actual test receipts. This is local
source work; it does not qualify the physical Mint touchscreen or real EV3 hardware.

## Production baseline (2026-08-13)

**The lean platform and KidX First Drive are the current production release on `main`.** The
feature landed in `5bddf69`; the live visual follow-up landed in `ecd130b`, and the current release
line includes both. `refactor/lean-platform` remains the pre-KidX integration line for provenance.

**KidX First Drive is shipped, not pending.** It has a bounded five-block language, runs those
blocks through the same steering API as a child or agent, and lets the existing First Drive scene
rules and Nestor judge the result. Left / Right produce opposite physical routes, Forward preserves
heading, every attempt restores north, and a scene-authored cyan marker makes direction visible.
The final live visual audit also caught and removed scene-store authoring chrome from the kid-facing
application route. The wide production capture has complete copy, no overlap or clipping, a clearly
framed robot and target, and state that agrees with the success screen.

    de3c7ba  preserve the EV3 robotics mission lab
    aebfe71  retire the archived legacy host
    f41b5d4  move the revival provenance record out of the product
    824fb92  name the asset library for what it is  (src/legacy → src/content)
    85f1842  reorganize verification around retained products  (tiers; 56 → 50 checks)
    d789aab  stop telling contributors to maintain deleted code
    539d7a8  give the EV3 mission lab a surface a child can use
    2477b81  make First Drive a real EV3 mission with scene rules and Nestor coaching
    5bddf69  add the first KidX program
    ecd130b  keep authoring chrome out of the app

What this branch did, in one line: the old GraphysX runtime is archived in another repo, so the
legacy host, the archive UI, the revival tooling and the parity ledger left. **The asset library
stayed** — 24.5 MB under `src/content/`, renamed rather than deleted, because it is read by the
runtime. Every converted experience, EV3, BallZ, the Center and AgentX stayed.

**Release verification is complete.** `npm run check` and `npm run lint` are green (278 passing
unit tests, one intentional skip). The focused EV3 browser smoke covers 171 entities, mission miss
and success, retry, held-Go driving, the six-block cap, deterministic programs, left/right physical
routes, heading repeatability, 72 px controls, and the absence of authoring chrome. The required
game client and screenshots were inspected at both 800×480 and 1280×720. The final clean Linux
release gate passed on its first workflow attempt in 1h21m, the atomic deploy and its production
smoke passed, and an independent live smoke found zero bad responses, console errors or page errors.

**Next, in the order that adds the most:**

1. **Phase 7, Linux Mint touchscreen PC validation.** The owner replaced the Raspberry Pi
   target with a freshly installed Linux Mint PC on 2026-09-10. SSH key access to ugKid is
   verified. Mint 22.3 Cinnamon/X11 uses the LG Display USB touchscreen on a Dell ST2220T
   optical monitor. An approved one-time boot into installed kernel 6.14.0-37 initially showed
   the same missed contacts as 7.0. After cleaning the screen, the owner confirms five reliable
   Menu open/close taps and all six fullscreen Firefox targets, including the lower-left corner.
   Matched receipts show trusted native touch with session-only `MOZ_USE_XINPUT2=1`; no
   calibration matrix was applied. Cleaning correlates with improvement; no exact obstruction
   or kernel regression is proved. Automatic locking is disabled and survived reboot.
   The owner opened KidX by touch and confirmed three Forward blocks, Run success and Try again.
   Drive acceptance exposed two application issues: a long press opens a browser menu/selects
   button text, and Left/Right change the direction indicator without yawing the chassis.
   The held-button gesture/visual-state correction and visible rover heading now pass the
   focused EV3 smoke and required game client on the rover-only revision `e77158b`. The owner confirms
   physical Drive holds, visible turns, release outside and Go success/retry; trusted native
   Firefox receipts show canceled context menus and reset to idle. Programs save/reload/open
   and replay to blue are also physically confirmed. One final full gate passed all 58 checks
   without retries on that revision. The integrated workbench uses the scene heading group
   for its EV3 model and retains the complete held-pointer lifecycle correction. Its own
   combined gate now passes 58/58 on `0561dcd`; the owner confirms controls and Tab/Shift+Tab
   have receipts. The owner subsequently confirms name copying with original preservation,
   list overflow scrolling and Escape/focus restoration, completing the remaining checklist.
   Do not restart broad touchscreen diagnosis. Continue from
   [current ugKid acceptance](docs/KIDX_UGKID_ACCEPTANCE.md). The existing
   800×480 browser measurements remain compact-layout evidence, not hardware qualification.
2. **Finish Phase 6 on real EV3 hardware.** LEGO V1.09H is identified over USB, with large motors
   on B/C. The owner observed the stop of one bounded B pulse; both motors remain unmounted,
   and direction is explicitly deferred to software polarity. The narrow CLI USB adapter now
   consumes timed inputs collected from the existing runner. Read-only identity and compiled
   preview pass. The first compiled Forward -> Stop run is physically confirmed: both motors
   turned and stopped. Left/Right inversion and stopping are also owner-confirmed. A real
   controller-process exit during a busy timed pulse ended with observed autonomous stopping
   and a read-only idle reply. Chassis direction/calibration, physical USB unplug, whole-host
   power loss and exact stopping latency remain unqualified; do not repeat the bench checks.
   Continue from [the USB adapter guide](docs/KIDX_EV3_USB.md).
3. **Phase 4, the application composition surface.** Deliberately not built yet: `?app=ev3-lab`
   remains one `if` in `main.ts`. Generalize it when a *second* application asks for it, not before.

Do not expand the Center, and do not extract an npm package or split the repository yet — both
are explicit product decisions, not oversights.

## What this is

A browser 3D scene engine where humans and AI agents co-author **one validated scene**. The
editor and `window.__GRAPHYSX__` are two interfaces over the same runtime.

Deploys to <https://graphysx.specialblend.ca> on push to `main`, gated by `npm run verify`.
After the atomic activation, production must serve a matching `release.json` and pass the
focused Great Slide browser canary. A failed canary makes the workflow red and atomically
restores the validated previous release; screenshots and results stay attached to the run.

## The invariant that matters most

Every editor control and every showroom interaction is an ordinary API call (`api.spawn` /
`update` / `interact` / `levels.*`). No bespoke host code holding scene state. Human and agent
edits land in the same revision history.

If you find yourself mutating the three.js scene graph directly to get something done, you are
breaking the product, not taking a shortcut. The modules that used to do that left with the
legacy host; everything here now goes through the API.

## Architecture

| File | Role |
| --- | --- |
| `src/platform-host.ts` | Renderer, camera, OrbitControls, ONE animation loop. |
| `src/agent-world-runtime.ts` | The v2 runtime: entities, Rapier physics, behaviours, deterministic `update(dt)`. |
| `src/agent-world-api.ts` | The one implementation of `GraphysXAgentWorldApi`. There used to be a second on the retired legacy route, and a new method had to land in both; it now lands in one place. |
| `src/platform-editor.ts` | Top bar, left scene tree, right inspector, bottom tabbed library, Levels workbench, media import dialog. |
| `src/ev3-first-program.ts` | The DOM-free first KidX language, runner and versioned browser-local program store: Forward, Left, Right and Stop, capped at six timed blocks and compiled only to steering inputs. |
| `src/ev3-program-library.ts` | Named-program dialog, explicit save/update/copy/delete, storage errors, unsaved edits and native modal focus behavior. |
| `src/ev3-mission-strip.ts` | The first *application surface*: First Drive's objective, clock, Nestor and Build / Run / Drive controls, reached by `?app=ev3-lab`. It consumes `api.rules` / `api.events`; both manual play and programs drive through `api.steer`. |
| `src/content/` | The asset library — 24.5 MB of converted scenes and media, read by the runtime. Formerly `src/legacy/`, renamed because the name was describing its origin instead of its job. |
| `server/scene-store.mjs` | The store server: scenes, relay, and the router that mounts everything below. |
| `server/live-sessions.mjs` + `server/live-missions.mjs` | Authenticated scene-scoped collaboration, and the pure mission reducer on top of it. |
| `server/asset-store.mjs` + `src/agent-world-media.ts` | Runtime media imports: datalake browse/import/upload; the browser converts foreign models to `graphysx-mesh-json` and registers them through `api.media.*`. |
| `server/host-entity-id-policy.mjs` | The one source of truth for the `live-agent:` / `live-mission:` / `live-nestor:` namespaces, imported by both trees. |
| `server/store-paths.mjs` | The one place a public id is allowed to become a filename. |

`verbatimModuleSyntax` stays on as ordinary hygiene. Its original reason — stopping two type-only
`race-scene` edges from silently becoming runtime imports and dragging a 1.4 MB monolith onto the
default bundle — retired with the monolith.

**Adding an entity type** — thread it through: the type union, `resolveEntity` (+guards),
`createEntityObject`, `rebuildPhysicsBody`, `updateSimulation`, `applyResolvedEntity`, the patch
path, `serializeEntity`, disposal, capabilities, the API, and the editor
palette. Follow how `emitter`, `terrain`, `water` and `flock` did it.

## Verification — read before running anything

Three layers, cheapest first. Use them in that order.

| Command | Cost | What it proves |
| --- | --- | --- |
| `npm test` | < 1s | Fast authority/resource contracts: inverse operations, missions, streams, stores, results, assets, and the gate itself. No browser, server, port, or lock. |
| `npm run lint` | ~70s | What the type checker cannot see — principally floating promises. |
| `npm run check` | ~13s | Typecheck + unit tests. The loop to run while building. |
| `npm run verify -- --tier=core` | ~10min | The platform and its front door: showroom, editor, standalone, levels, rules, triggers, round-trip, command validation, asset guards. |
| `npm run verify -- --tier=apps` | ~15min | One application or content family per check. Run when you touch one. |
| `npm run verify` | ~40min+ | Everything, including the deep protocol tier. What a release runs. |

Screenshots land in `output/verify/`. For any visual change, actually look at them.

**Write a unit test when you can.** The rule for `test/` is narrow — no browser, no server, no
port — and that is exactly what makes it fast enough to run between edits. `test/README.md`
explains what belongs there and what does not. Anything needing a running system is a smoke and
belongs in `scripts/`.

### Running the full gate

- **Never run two verifies at once — the gate refuses to.** A run software-rasterises WebGL
  (Chromium with `--use-angle=swiftshader-webgl`), so every 3D smoke renders on the CPU.
  Measured: **one** run took ~70% of a 16-core box — 113 CPU-seconds in a 10-second window. Two
  do not go twice as fast, they starve the machine, including whatever browser someone is using
  to look at the product. `scripts/verify-guard.mjs` holds a machine-global lock (it covers
  worktrees, which a per-checkout lock could not). Queue politely with `npm run verify -- --wait`;
  use `--force-lock` only when you have verified the holder is dead.
- **Never pipe the gate through `tail`/`head`** — `$?` becomes the pipe's and the summary is
  truncated. Redirect to a file and read the `=== verify summary ===` block.
- **A retried check says so.** The gate retries a smoke that died on a transport signature, and
  only that: never on a deadline kill, never on an assertion failure. The summary prints
  `PASS (retried: …)`. CI tolerates zero retried passes by default; local runs retain the
  historical allowance of 3, and an explicit non-negative `VERIFY_MAX_RETRIES` overrides either.
  If you see retries, suspect the machine before the product.
- **If the app freezes while you work, check for a running gate before suspecting the app.** A
  whole session went to a "lag" that was a concurrent verify. The tell: the freeze is a *total*
  stall — camera, animation, everything resumes together — and a CPU profile shows V8 getting a
  fraction of the samples it is owed, with `(idle)` on top. That is the OS descheduling the tab.
  The showroom's median frame is 13.3 ms.
- **`dist/` is shared, and the lock does not cover it.** A verify racing a bare `npm run build`
  from another session fails with `ENOTEMPTY: dist\assets` — observed.
- **Never weaken an assertion to make it pass.** Three real bugs were caught only because strict
  assertions were kept: objects falling through the world, dead clicks on scenery, and a console
  error on every production page load.
- **If a smoke fails with `net::ERR_*` or a bare `fetch failed`, suspect the harness.** Two such
  bugs are fixed and both were transport-level: a static server using chunked encoding with no
  `Content-Length` (reset on the largest chunk), and servers not setting `keepAliveTimeout`, so
  undici reused sockets Node had closed after 5s. These signatures are exactly what the gate's
  retry classifier matches.
- **The live mission render-budget smoke pins its test-device hardware signals.** The product
  correctly selects `balanced` on GitHub's four-vCPU runner, while that smoke deliberately
  compares the `high` and `mobile` budgets. Its pre-navigation harness therefore reports 16
  cores / 8 GiB, exactly like `probe-render-profiles.mjs`; do not remove the pin or change the
  product selector to make the test environment fit the assertion.
- **The stalled-reader security burst is intentionally about 19 MiB.** A clean Linux runner
  can absorb roughly 6 MiB in receive buffering plus 4 MiB in send buffering before the
  server's own 4 MiB retained-stream guard becomes observable. Fifteen maximal entities over
  38 operations crosses that finite envelope, and the healthy-reader control consumes the
  identical burst; seed + burst + final control operation exactly fits the 40-operation bucket.
- **Mission station Y is animated state, not the authored anchor.** AgentX station targets use
  Y = 0.36, but `state().agents[].position` exposes the rendered transform and its intentional
  bob (up to 0.09 while working). Arrival waits must retain the 0.0005 tolerance on X/Z and
  leave Y to the following animation-envelope assertion; polling all three axes waits for a
  timing-dependent sine zero crossing. Do not widen one scalar tolerance, disable animation,
  or drop the station/stage and cross-client projection checks.
- **Mint expiring fixture invitations at their point of use.** The browser fixture deliberately
  gives invites a 600-second TTL. A clean Linux run reached Carol's late initial-join race after
  977.5 seconds, so a startup-minted code was correctly rejected before the client could request
  the held snapshot. Keep the TTL and barrier strict; create late-phase one-use credentials
  immediately before arming their race instead of coupling coverage to total suite duration.
  A longer invite would hide this fixture bug and weaken the policy being exercised.
- **A wedged run used to hang forever.** `runSmoke` awaited `close` with nothing bounding it, and
  two verify parents were found alive **9.5 and 7.7 hours** after launch holding Chromium trees.
  There are now deadlines (10 min/smoke, 30 for the live browser contract, 10 min/build; all
  env-overridable) and signal cleanup, so Ctrl-C kills the tree instead of orphaning it.
- **Judge liveness from `output/verify/*.png` mtimes**, not from elapsed time, and run the gate
  backgrounded.

## Where the product stands

The v1 bar is met. `PRODUCT_SPEC.md` §8.1 is the authoritative status table; the milestone note
at the end of `progress.md` records how it was reached.

Shipping: a clean `PlatformHost`; the full agent API and tool bridge (90 tools); the rebuilt
editor; the ASCII/grid level workbench with lossless round-trip; skyboxes, particle emitters,
heightmap terrain with a Rapier heightfield collider, reflective water, flocking, crowds, force
fields, formula fields, DNA trees, a 2D overlay layer, generative surfaces, and scene-authored
fixed/revolute/rope joints; scene-native model colliders (`auto` / `convex-hull` / static-only
`trimesh`); the media library; the scene store, scene browser and results boards; live
collaboration sessions with server-authoritative missions.

All three front-door destinations (§5) are live: the showroom, **Games & Playgrounds** (every
row is `api.levels.play(id)`) and **Browse Scenes** (curated starters that open in the editor).
BallZ is a finished game — the original two-body control model as scene vocabulary, driven by
the same `api.steer` call an agent makes. On the starter course that is not a figure of speech:
the play HUD carries **◈ Race AgentX**, which drives the course through those same calls,
finishes in 11.35s and hands its trajectory back as the ghost you race.

`src/agent-coach.ts` is the whole of it, and two of its properties are load-bearing:

- **A program is inputs at times, never a recorded time.** Rapier is deterministic for a build
  and platform and not across them, so a baseline shipped as data would quietly stop being true
  on someone else's machine. The run is computed where it is shown.
- **Adding a course means recording one, not writing one.**
  `node scripts/record-coach-line.mjs --level <id>` drives closed-loop — reading the ball's
  position and re-aiming sixty times a second — and prints the inputs it issued as a paste-able
  `registerCoachProgram` block. It refuses to print a line that did not finish. `PROGRAMS` is a
  small explicit map, and a course that is not in it gets no button at all, because a coach that
  guessed a driving line would be offering advice it has no basis for.

Bit-identical replay is *false* and was measured: two runs of one program on one page part by
1.4mm over three seconds, so `coachRunsAgree` checks reproducible-within-5cm. The gap to a real
fault is three orders of magnitude — dropping a single `kick` moves the ball units.

`scripts/smoke-roundtrip.mjs` is 99 property and rejection checks set through the public API and
read back four ways. It exists because the same bug kept recurring in different clothes: **a
surface that writes state without ever reading it back.** Run it after adding any settable
field, and prefer an object-verified check over a storage round-trip where one is possible.

**The archive parity ledger and its audits are gone** (`f41b5d4`). They inventoried a 5.7 GB
archive to prove the revival was faithful; that job finished, the old application lives in its
own repository, and a 7.1 MB ledger plus four audit scripts were being carried by a product that
no longer answers to it. What was kept is the thing with ongoing value: the asset library, now
`src/content/`. If you need the provenance record, it is in the archive repo and in the history
of this one.

### Applications, and why `?app=` takes an id

The editor is a correct tool aimed at the wrong person. Reaching the EV3 lab through Browse
Scenes was measured at desktop, 1024×600 and 800×480: **218 controls, every one under 44px**,
four authoring panels around a postage stamp of the lab. `?app=ev3-lab` opens the same scene in
its own surface instead — First Drive's mission card and eight Program-mode actions, none under
72px at 800×480.

- **The surface holds no scene state.** Manual controls and the five-block program runner both
  reduce to `api.steer` on the drive base. The EV3 document declares the 30-second run,
  drive-base subject and blue finish through `rules`; red miss lanes are trigger entities.
  Nestor reads `api.events` and `api.rules.status()` in the host's shared frame loop. An agent
  sees and drives the same attempt the child does.
- **First Drive is real, and deliberately one mission.** Hold Go and the dynamic rover reaches
  the luminous blue ring in about 2.3 seconds. A red crossing keeps the attempt alive and makes
  Nestor coach toward the middle; success or timeout stops steering and offers Try again. The
  focused smoke proves both forced verdicts and the actual held-button path at 800×480.
- **The first program is deliberately not a framework.** Forward, Left, Right and Stop are timed
  inputs, programs stop at six blocks, and three Forward blocks solve First Drive in about 1.8
  seconds. A program that stops early leaves the scene's mission alive and makes Nestor recommend
  the missing Forward block. Build mode pauses the clock and rover until Run. Left / Right make
  repeatable opposite quarter-turn routes, Forward preserves that heading, and the cyan direction
  marker keeps the logical program visible on the rover.
- **It is keyed by id, not by a boolean**, because it is the seam a second application uses. That
  is the entire architectural claim so far, and it is deliberately still one `if` in `main.ts` —
  generalize it into a composition surface when a second application exists to reveal what the
  shape should be, not from a diagram.
- **`onExit` is required, not optional.** The surface covers the whole screen, and a mode a child
  cannot leave is a trap.
- The render-settings disclosure is hidden while a surface is mounted (it is pinned bottom-right
  at z-index 120 and competes with the surface controls). Dodging around it would have been the
  worse fix.

### Portals, and why the destination is a tag

A portal in the showroom is an entity carrying `portal-to:<entityId>` in its tags, read by
`showroom-interaction.ts` the same way `nestor-topic:<topic>` already is. Clicking it moves the
camera to that entity.

- **Travel is a camera move, not a scene load.** Slice 7 requires the Center's places to share one
  performance budget, and only things that coexist can. A portal that loaded a different world
  would be the Games shelf, which already exists.
- **The destination lives in the scene**, so it survives export and reload, an author can retarget
  it in the inspector, and an agent can build another with an ordinary `api.spawn`. The host
  interprets the tag and holds no destination of its own. `smoke-showroom` asserts the tag is in
  the *exported document* specifically, because a table of portals in TypeScript would pass every
  behavioural check and still be host code.
- A portal naming a destination that is not in the scene falls through to ordinary focus rather
  than doing nothing — a dead click on scenery is the failure that module exists to remove.

Adding one costs no entities: tag an existing prefab. Adding a *place* does cost entities, and the
budget to hold is the showroom's real median frame of 13.3ms — not the headless number, which is
software-rasterised and reports roughly 290ms regardless.

### Where proposals come from

`src/coauthor-provider.ts` is the seam that lets a model compose a proposal instead of Nestor.
Two things about it are worth knowing before touching it:

- **No provider is configured by default, and none is required.** With nothing set the page makes
  no request at all. `VITE_GRAPHYSX_PROPOSAL_URL` bakes one in; `?propose=<url>` sets one for a
  session. The endpoint is expected to be same-origin and to hold its own credentials — a key in
  the bundle is a key handed to every visitor.
- **A provider's reply is hostile input.** It returns commands that mutate the user's scene, so
  it is validated before a card exists: unknown ops refused, size bounded to what a person can
  review, and host-only id namespaces refused through `server/host-entity-id-policy.mjs` — the
  same module the runtime enforces on commit. A provider that could claim `live-agent:` could
  forge a teammate, and it would look authentic because it would BE an ordinary entity.

What makes it safe to offer at all is structural rather than careful: the output becomes an
ordinary `CoauthorProposal`, which cannot commit itself. Downstream, nothing can tell a
provider-composed proposal from a local one, because there is nothing to tell apart.

## Known evidence boundaries — limits, not placeholders

- The **Projection effect** and the **BallZ fluid-layer shader** stay SOURCE-ONLY: exhaustive
  binding searches by exact filename and by parameter found no host loader or callsite.
- The **Arduino hardware panel** stays SOURCE-ONLY: the archive preserves a physical-device UI
  and no faithful browser device binding.
- **Five zero-byte files** are explicitly UNRECOVERABLE.
- The **Garage** is intentionally static: no garage driving binding survives.
- **Multiple composited overlay layers** are out of scope, as is p5-to-texture.

## Known defects

- **Ball drop retuned 9 m/0.52 → 6 m/0.34** partly for test stability. Real justification, mixed
  motive.
- ~~`?host=legacy` shows missing archive textures~~ — **fixed by removal** (`aebfe71`). The
  legacy host route is gone. Comments in `agent-world-flock.ts`, `agent-world-formula.ts` and the
  `archive-*` modules still mention `?host=legacy` when describing where that code came from;
  those are provenance notes about the past, not live routes.
- **A live session's mission event ledger does not clear.** It is retained for the session's
  whole lifetime so a retried event keeps returning its original receipt. At the cap the only
  remedy is a new session, and the error now says so. Owner controls hold a reserve so a session
  can always still be directed and closed.

## Enrichments beyond v1

Nothing here blocks a release; pick by value rather than by order.

- **High-resolution skies.** The tooling half is done: `scripts/vendor-sky-from-hdri.mjs`
  converts any equirect Radiance HDR into a correctly oriented six-face set in the archive file
  convention, with a coarse-reprojection `--verify` that catches naming, orientation and
  encoding faults against a ~1/255 JPEG floor. What remains is curation: download the panoramas
  (blocked from the build sandbox), run the tool per set, and add registry entries with real
  provenance to `agent-world-skies.ts`.
- **Splitting the two large product files.** `agent-world-runtime.ts` and
  `platform-editor.ts` are past comfortable navigability. The runtime has already been
  decomposed at its edges — terrain, water, flock, crowd, dna, particles, force fields all live
  in their own modules — so the seams exist; what remains is entity resolution, physics rebuild,
  simulation and serialization, which is roughly four more files. This is a multi-session
  refactor and should be its own change, not a rider on something else.
- `scripts/smoke-live-sessions-browser.mjs` is large enough to need its own review before
  changes. A test that cannot be reviewed safely is a test that eventually gets deleted instead
  of fixed.

## Ops

- Production nginx has **gzip and immutable caching applied manually** (measured 3.65× on the
  largest chunk). `ops/nginx/graphysx.specialblend.ca` has drifted from the live config —
  re-running `ops/install-nginx.sh` **will overwrite it**.
- The store server is deployed and restarted by `deploy.yml` as a two-phase transaction: the
  store syncs *before* the web release is activated, both halves roll back together on any
  failure, and the deploy proves the store's listener is loopback-only via `ss` before
  continuing. It restarts only when the server payload's git tree actually changed, because
  sessions are in-memory and every restart drops everyone collaborating.
- Prototyping on UGBrutal: `npm run dev -- --host` → <http://192.168.2.12:4173/>. The staging
  workflow is manual-only by design.
- **The repo is PUBLIC.** Never add a `pull_request:` trigger to `staging.yml` while a
  self-hosted runner is registered — a fork's PR would execute code on UGBrutal.

## Working style that paid off

- **Verify claims against the running system, not the docs.** This ledger has been wrong: it
  once claimed work was unpushed and DNS unconfigured; all three claims were false. Before
  working any register or roadmap entry, check it against HEAD with two search methods.
- **Adapt recovered code, don't rewrite it.** `archive-skybox.ts` already solved TV3D face
  reordering; the retired `nature-lab.ts` already had working boids, and `agent-world-flock.ts`
  is that code graduated rather than reinvented. The pivot's mistake was reading "not
  v2-expressible" as "rebuild from zero" instead of "wrap behind a v2 interface".
- **Look at it before you believe it.** The EV3 surface passed on every number it was measured
  by while the camera framed the room instead of the robot and the render-settings widget
  clipped the Launch button to "Laun". Both were obvious in a screenshot and invisible to the
  assertions. This is the third time on this project that green checks coexisted with a visibly
  broken scene.
- **Stage commits by explicit path. Never `git add -A`.** Several sessions have shared this tree
  concurrently, and a broad add has already swept one session's work into another's commit under
  an unrelated message — twice.
- **A cap on one request is not a bound on the system.** The live session's per-request limits
  were all individually correct and composed into gigabytes of retained state. When you add a
  limit, ask what accumulates behind it.
