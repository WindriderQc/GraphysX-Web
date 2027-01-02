import { parseArgs } from "node:util";
import { parseVerifyShard, planVerifyShards } from "./verify-shards.mjs";

// Release inventory shared by the runner and project counts; importing it starts no work.
export const VERIFY_STATIC_CHECKS = {
  unit: { command: "node", args: ["--test", "test/*.test.mjs"] },
  typecheck: { command: "npx", args: ["tsc", "--noEmit"] },
  lint: { command: "npx", args: ["eslint", ".", "--max-warnings", "0"] },
  build: { command: "npx", args: ["vite", "build"] },
  "rapier-heightfield": { command: "node", args: ["scripts/probe-rapier-heightfield.mjs"] },
  "rapier-materials": { command: "node", args: ["scripts/probe-rapier-material-parity.mjs"] },
};

// `gpuReception`: a live journey that needs hardware WebGL. Software rendering (devX's
// SwiftShader) cannot keep its two live pages and real-time gestures faithful, so the gate
// reports it as not run unless `--gpu-receptions` is given on a machine with a GPU.
// See "GPU receptions" in docs/CI_PERFORMANCE.md.
export const VERIFY_SMOKES = [
  { name: "ballz-2011", tier: "apps", script: "scripts/smoke-ballz-2011.mjs", covers: "2011 Level 0 C++ branch, exact station and slope, scoreless play, chase, restart and cold Studio save" },
  { name: "native-gameplay", tier: "apps", script: "scripts/smoke-native-gameplay.mjs", covers: "Eight source-specific rules/HUD/cameras, Suzanne keyboard and mouse torque, rendered last-lap traces, native molecule grid, Studio edits and cold play with saved controls, four viewports" },
  { name: "native-gameplay-arduino-intro", tier: "apps", script: "scripts/smoke-arduino-intro.mjs", covers: "ArduinoGUI welcome, looping source capture picker, all three BallZ levels, Z to Math, N to return, mobile layouts and edited cold Studio save" },
  { name: "scene3d-race-options", tier: "apps", script: "scripts/smoke-scene3d-race-options.mjs", covers: "Recovered selector choices, two-ring default, real all-ring finish and ten ordered laps, five-minute expiration and fresh replay, exact cold Studio reload" },
  { name: "native-gameplay-suzanne-contacts", tier: "apps", script: "scripts/smoke-suzanne-contacts.mjs", covers: "Suzanne 1 and 2 floor and wall rebounds, oblique transfer, both wingtips, high spin and cold replay of an edited Studio scene" },
  { name: "native-gameplay-lifecycle", tier: "apps", script: "scripts/smoke-native-gameplay-lifecycle.mjs", covers: "Answering store before/after Games entry, real Studio pointer, board framing and named save on desktop/mobile; delayed source/Unity ownership, disposal and retry fences" },
  { name: "native-gameplay-arduino-contacts", tier: "apps", script: "scripts/smoke-arduino-contacts.mjs", covers: "ArduinoGUI Level 2 single, paired and triple human impacts, wall rebounds, repeat rescue with preserved spin and run state, Level 3 stack collapse, high-speed can rotation and platform lap with score in game and after cold Studio reopen" },
  { name: "native-gameplay-arduino-effects", tier: "apps", script: "scripts/smoke-native-gameplay-arduino-effects.mjs", covers: "Original material maps, Level 2 wander and rendered effects, mouse torque and cancellation after cold Studio reopen, durable three-level records, concurrent tabs and storage denial" },
  { name: "native-particles", tier: "apps", script: "scripts/smoke-native-particles.mjs", covers: "34 TVPJ/TVP variants, full-lifetime native billboards, 15 DDS decodes and original JPEG, one-shot/replay, responsive framing, authored restart/guard and exact Studio save across browser process restart" },
  { name: "native-particles-lifecycle", tier: "apps", script: "scripts/smoke-native-particles-lifecycle.mjs", covers: "Delayed source preserves foreign same-ID worlds, prior edits and early Studio handoff; failed source and post-load ownership fences" },
  { name: "emitter-animation", tier: "apps", script: "scripts/smoke-emitter-animation.mjs", covers: "Actual emitter-key seek/loop controls, birth properties, three optional reconstruction sprites, original diagnostics/provenance, four viewport fits, actual Studio preset inspector and exact edited save across browser process restart" },
  { name: "device-replay", tier: "apps", script: "scripts/smoke-device-replay.mjs", covers: "SerialComm and ArduinoCtrl offline exchanges, file round trip, CubX RTC transfer across midnight, Studio restart and no hardware calls" },
  { name: "device-lab-unity", tier: "apps", script: "scripts/smoke-device-lab-unity.mjs", covers: "Both native Unity compositions, actual mesh picking, held inputs on shared frames, native camera, edit ownership, responsive controls and exact Studio snapshots across process restart" },
  { name: "device-lab-unity-lifecycle", tier: "apps", script: "scripts/smoke-device-lab-unity-lifecycle.mjs", covers: "Both Unity source loads fence foreign same-ID worlds, pre-source edits and Studio handoff; camera/input listeners detach and edited views cannot be replaced" },
  { name: "device-lab", tier: "apps", script: "scripts/smoke-device-lab.mjs", covers: "Native protocol frames, firmware-based Atmel RTC with eight alarm slots, input monitor, sonar and servos, edited Studio snapshot across process restart, responsive controls and world ownership fences" },
  { name: "archive-prototypes", tier: "apps", script: "scripts/smoke-archive-prototypes.mjs", covers: "Complete evaluated Blender Level1, BallZ2015 startup X model and native TV3D pose comparisons, per-render follow camera, isolated restart, exact edited Studio saves across process restart and 320/390/844 framing" },
  { name: "archive-prototypes-lifecycle", tier: "apps", script: "scripts/smoke-archive-prototypes-lifecycle.mjs", covers: "Both prototype visits fence delayed source from foreign same-ID worlds and authored edits, cancel at Studio handoff and release native/follow camera ownership" },
  { name: "archive-selectors", tier: "apps", script: "scripts/smoke-archive-selectors.mjs", covers: "Five native sky cubes, real click and per-render zoom, panorama and scoped garage sky, original Impreza/DDS/terrain, clipped water reflection/refraction, native relief in a separate tab, solver drop, free camera, exact edited Studio save after process restart, cold framing and 320/390/844 layouts" },
  { name: "archive-selectors-lifecycle", tier: "apps", script: "scripts/smoke-archive-selectors-lifecycle.mjs", covers: "Both native selectors preserve foreign same-ID worlds and pre-source edits, cancel delayed source at Studio handoff and release camera ownership during transitions" },
  { name: "octagon-hunts", tier: "apps", script: "scripts/smoke-octagon-hunts.mjs", covers: "Playable Unity octagon, two rescue missions, physical hunts, records, touch, edited Studio export and cold replay" },
  { name: "zombiekiller", tier: "apps", script: "scripts/smoke-zombiekiller.mjs", covers: "Per-render physical camera follow/fixed overview, native cage/textures, movement/grounded jump/shots/occlusion, infection/height contact/finish/reset, exact edited Studio save with disk process restart, test return and 320/390/844 input release" },
  { name: "zombiekiller-lifecycle", tier: "apps", script: "scripts/smoke-zombiekiller-lifecycle.mjs", covers: "Delayed ZombieKiller source cannot replace a foreign same-ID scene or a document handed to Studio; browser/HTTP/console errors collected" },
  { name: "ballz18", tier: "apps", script: "scripts/smoke-ballz18.mjs", covers: "Eight native Blender meshes, original FBX cage, restored Ethan walking and navigating with skinned animation, actual player and AI three-lap torque race, countdown/audio, pause/restart/input release, grounded jump, modified Studio/save/cold reopen, persistent AI and 320/390/844 layouts" },
  { name: "ballz18-contacts", tier: "apps", script: "scripts/smoke-ballz18-contacts.mjs", covers: "Unity Level01 fixed ticks, Ground-only jump, three-dimensional BallAI trigger and Ethan capsule advancing the shared target after a cold Studio edit" },
  { name: "ballz18-lifecycle", tier: "apps", script: "scripts/smoke-ballz18-lifecycle.mjs", covers: "Delayed BallZ18 source cannot replace a foreign same-ID scene or a document handed to Studio; browser/HTTP/console errors collected" },
  { name: "xml-worlds", tier: "apps", script: "scripts/smoke-xml-worlds.mjs", covers: "All 19 original XML records, independent native bounds, two optional path repairs, tiny-object and undo framing, exact source download, authored edits, cold Studio, position transfer with undo/redo and 320/390/844 layouts" },
  { name: "scene3d-editor", tier: "apps", script: "scripts/smoke-scene3d-editor.mjs", covers: "Scene3D EditorScreen entry, PPL, physics, targeting, incremental SceneNET XML, undo/redo, narrow viewport and cold Studio reopen" },
  { name: "stockroom-scenes", tier: "apps", script: "scripts/smoke-stockroom-scenes.mjs", covers: "Six source XML documents, 36 original active records, V1_0 loader materials and colliders, native object pivots, BonedGate animation, original XML downloads, Studio edits and cold saves" },
  { name: "blender-gates", tier: "apps", script: "scripts/smoke-blender-gates.mjs", covers: "Three authored Blender gate studies, evaluated meshes and native camera, source-frame motion, replay and two named cold Studio saves including the selectable Suzanne2 X animation" },
  { name: "ballz-ring-field", tier: "apps", script: "scripts/smoke-ballz-ring-field.mjs", covers: "Archive entry, all 75 source placements, original BallZ2015 pickup sprite and coin, retargeted one-shot replay, mobile focus, edited Studio saves after process restart and same-ID replacement ownership" },
  { name: "ballz2015-course", tier: "apps", script: "scripts/smoke-ballz2015-course.mjs", covers: "Native Suzanne mesh, spherical pickup contact, real driving, original cues, two-ring results, durable named records and a cold Studio round-trip" },
  { name: "ballz2015-early", tier: "apps", script: "scripts/smoke-ballz2015-early.mjs", covers: "Earlier C++ scene, cube stacks, planets, flight and day/night cycle, XML capture, cold Studio play, grounded jumps and a continuous pickup, lift and Finish lap on an edited copy" },
  { name: "ballz2015-host", tier: "apps", script: "scripts/smoke-ballz2015-host.mjs", covers: "Dynamic slider, physical lower stop and contact-driven gate, original Gate1 one-shot and CubX actors, BigWay XML, camera-facing flame and cold Studio replay" },
  { name: "xml-worlds-lifecycle", tier: "apps", script: "scripts/smoke-xml-worlds-lifecycle.mjs", covers: "Delayed XML source metadata cannot replace a foreign same-ID document or a world already handed to Studio; browser/HTTP/console errors collected" },
  { name: "ballz-descents", tier: "apps", script: "scripts/smoke-ballz-descents.mjs", covers: "Nine TVM descents, RacinX tunnel, StockRoom pit, keyboard finishes, records, restart, touch and two cold Studio replays" },
  { name: "ballz-tracks", tier: "apps", script: "scripts/smoke-ballz-tracks.mjs", covers: "Nine distinct native track geometries including BallZ2015 Level1, all source bounds/materials, Slide1 comparison, exact trimesh/convex drop, Studio/save/cold reopen and 320/390/844 layouts" },
  { name: "ballz-tracks-lifecycle", tier: "apps", script: "scripts/smoke-ballz-tracks-lifecycle.mjs", covers: "Delayed BallZ metadata cannot replace a foreign same-ID world or a document already handed to Studio" },
  { name: "ballz-tracks-hosts", tier: "apps", script: "scripts/smoke-ballz-tracks-hosts.mjs", covers: "Slide1A and RacinX original assemblies, independent ball definitions, ring fields and named cold Studio saves" },
  { name: "revival-playground", tier: "apps", script: "scripts/smoke-revival-playground.mjs", covers: "Original GLB/sky/terrain/morph composition, 16 effective controls, shader pause/step, full terrain range, user edits, Studio/save/cold reopen and reduced-motion 320/390 layouts" },
  { name: "revival-dominus", tier: "apps", script: "scripts/smoke-revival-dominus.mjs", covers: "All 65 native models, all 61 editor records, framing missing XML pivots, TV3D plant alpha test, measured bounds for 28 port placements, view undo/redo, material edits, Studio persistence and unobscured mobile models" },
  { name: "revival-lifecycle", tier: "apps", script: "scripts/smoke-revival-lifecycle.mjs", covers: "Real delayed source responses cannot replace a foreign same-ID world or a document already handed to Studio" },
  { name: "cubx-workshop", tier: "apps", script: "scripts/smoke-cubx-workshop.mjs", covers: "Sixteen CubX actors, frame selection, native glyphs, responsive views, Studio animation replay and still handoff" },
  { name: "cubx-atmel", tier: "apps", script: "scripts/smoke-cubx-atmel.mjs", covers: "Native Atmel welcome: SYSTEM burst and replay, marble note placement and history, eight source click meshes and cycles, rigid waiting, idle orbit and wake, local clock, schedules, mobile framing, Studio save/reload and ownership fences" },
  { name: "studio-return", tier: "core", script: "scripts/smoke-studio-return.mjs", covers: "Actual Home/Simple/Complete/catalogue return and real advancing clock, intentional pause and foreign document retained; behaviour with light renderer" },
  { name: "studio-simple", tier: "core", script: "scripts/smoke-studio-simple.mjs", covers: "Human Simple Studio, 1440/390/320/844 layouts, real edits and blur clicks, unobscured framing, undo/redo, simulation, named save/open/reload, Complete mode, JSON import/export and native Maison material preservation" },
  { name: "my-creations", tier: "core", script: "scripts/smoke-my-creations.mjs", covers: "Existing scene/DNA/guided saves and both draft generations, search/focus, collision-safe copies, unreadable export, stale-tab and quota guards, cold draft restore, real disk-profile browser restart, original-byte custody and blocked storage" },
  { name: "quest3", tier: "core", script: "scripts/smoke-quest3.mjs", covers: "NACRE: desktop and tracked-controller power-cell missions, animated Earth/clouds/reactor/doors, spatial audio/listener, cancellation, checkpoints, PBR/KTX2, lightmaps, batches/LOD, API round-trip, mobile and synthetic XR; not headset acceptance" },
  { name: "quest3-controls", tier: "core", script: "scripts/smoke-quest3-controls.mjs", covers: "NACRE: denied and retried XR entry, reduced-motion camera, occluded touch targets, XR grab and console selection" },
  { name: "quest3-diagnostics", tier: "core", script: "scripts/smoke-quest3-diagnostics.mjs", covers: "NACRE: matching moving missions in Economy and Balanced synthetic XR, rendered timings by zone and a downloaded session report" },
  { name: "gltf-recovery", tier: "core", script: "scripts/smoke-gltf-recovery.mjs", covers: "Native GLB fallback after missing LOD and in-place repair of an ignored material override" },
  { name: "audio-scene", tier: "core", script: "scripts/smoke-audio-scene.mjs", covers: "Web Audio decoding across scene replacement, positional source identity, overlapping cues and failed decode recovery" },
  { name: "ten-workshop", tier: "apps", script: "scripts/smoke-ten-workshop.mjs", covers: "Unified Math Lab: make-ten and subtraction practice, count/add exploration, shared links and history, local recovery and editor handoff" },
  { name: "vr-lab", tier: "core", script: "scripts/smoke-vr-lab.mjs", covers: "VR lab: desktop fallback and synthetic XR lifecycle/input, local controller models/button animation, hands, cancelled grabs, host post/inset restoration; not headset acceptance" },
  { name: "llmx-core-embed", tier: "apps", script: "scripts/smoke-llmx-core-embed.mjs", covers: "Core-hosted Forge module: native scoped routes, Family cookie, one text turn, graphical assets and mobile" },
  { name: "llmx-world", tier: "apps", script: "scripts/smoke-llmx-world.mjs", covers: "Full world proposals: authored scenery, textures, lights, paths, physics/impulse/joints, undo and saved reload" },
  { name: "agent-mcp", tier: "core", script: "scripts/smoke-agent-mcp.mjs", covers: "Two MCP clients share a visible native world: edits, revision conflict, save/reload, camera and real PNG capture" },
  { name: "llmx-creation-actions", tier: "apps", script: "scripts/smoke-llmx-creation-actions.mjs", covers: "Native scene proposals and exact receipts, stale undo rejection, corrected French math history and workshop separation" },
  { name: "llmx-creation-math", tier: "apps", script: "scripts/smoke-llmx-creation-math.mjs", covers: "Deterministic quantities, discrete steps, undo/redo, portrait camera and workshop visibility during ordinary creation" },
  { name: "llmx-creation-library", tier: "apps", script: "scripts/smoke-llmx-creation-library.mjs", covers: "UI-authored math, named copy/rename/open/reload and stale world rejection" },
  { name: "llmx-creation-family", tier: "apps", script: "scripts/smoke-llmx-creation-family.mjs", covers: "Isolated Family worlds and traffic, mobile counting controls, personal restoration and saved math resumption" },
  { name: "llmx-conversation-session", tier: "apps", script: "scripts/smoke-llmx-conversation-session.mjs", covers: "Disabled conversation, exact missing-session recovery and failed/uncertain opening recovery" },
  { name: "llmx-conversation-turns", tier: "apps", script: "scripts/smoke-llmx-conversation-turns.mjs", covers: "Text/opening, explicit audio choice, stale callbacks, interruption and cleanup recovery with intercepted transport" },
  { name: "llmx-conversation-replay", tier: "apps", script: "scripts/smoke-llmx-conversation-replay.mjs", covers: "Exact restored voice replay, environment/visibility/mute/exit cancellation and turn identity" },
  { name: "llmx-face-embed", tier: "apps", script: "scripts/smoke-llmx-face-embed.mjs", covers: "Built <llmx-face> module alone: one file, drawn mask, presence contract, speaking/sleeping, math scene receipts and release on removal" },
  { name: "llmx", tier: "apps", script: "scripts/smoke-llmx.mjs", covers: "Forge appearance lifecycle, save/reload, reduced motion, immediate camera, environment selection and Center return" },
  { name: "diskx", tier: "apps", script: "scripts/smoke-diskx.mjs", covers: "DiskX city from the synthetic fixture: districts as entities, real 3D click dive, breadcrumb/up, hover card, HUD list parity, Center return" },
  { name: "diskx-embed", tier: "apps", script: "scripts/smoke-diskx-embed.mjs", covers: "Built <diskx-city> module alone on a Core-like page: same-origin Data Toolbox GETs only, ready and group receipts, host CSS sizing, refused attributes" },
  { name: "diskx-show", tier: "apps", script: "scripts/smoke-diskx-show.mjs", covers: "Janitor show over the city: demo scenes leave the document unchanged; Core page default list, paged ledger, duplicates/pairs/target/summary, selection and gestures, tour, live play attribute, refused steps, GET only" },
  { name: "ecosystem", tier: "apps", script: "scripts/smoke-ecosystem.mjs", covers: "The connected house: 25 tagged nodes, Nestor's default tour and every stop's picture, document unchanged, play advances on the clock, real 3D click on a machine and Escape, play list honoured and unknown stop refused, mobile bar" },
  { name: "ballsy-setup", tier: "apps", script: "scripts/smoke-ballsy-setup.mjs", covers: "Guided two-pad stick/brake check, native keyboard select, isolated receipts without room credentials, replacement/unplug invalidation, compact layouts and keyboard fallback" },
  { name: "ballsy-entrypoints", tier: "apps", script: "scripts/smoke-ballsy-entrypoints.mjs", covers: "Real front-door clicks to Games/Ballsy and Workshops/VR, close and reopen shelves, desktop workshop controls and return navigation" },
  { name: "ballsy-camera-finish", tier: "apps", localOnly: true, script: "scripts/smoke-ballsy-camera-finish.mjs", covers: "Real rendered adaptive camera at four viewports, close/separated/turn/bridge poses, physical two-lap individual and close finishes, visible celebrations, pause and rematch; optional explicit A/B baseline" },
  { name: "ballsy-contact-visual", tier: "apps", gpuReception: true, localOnly: true, script: "scripts/smoke-ballsy-contact-visual.mjs", covers: "Physical ball contact and native shadow diagnostics; real mouse drag/release via the host/giant relay, impact and bounded splat captures in both views" },
  { name: "ballsy-shared-vr", tier: "apps", gpuReception: true, localOnly: true, script: "scripts/smoke-ballsy-shared-vr-product.mjs", covers: "Real host/giant relay with shared VR session/input: controller and hand throws, local models, loss cancellation, lifecycle and desktop return; synthetic native XR, not headset acceptance" },
  { name: "ballsy-giant", tier: "apps", gpuReception: true, script: "scripts/smoke-ballsy-shovel.mjs", covers: "Physical controller-grip shovel, motion vs stationary hold, actual terrain excavation, live host/giant relay, tracking/exit cancellation and desktop direct digging; XR via pinned IWER" },
  { name: "ballsy-volcano", tier: "apps", script: "scripts/smoke-ballsy-loop.mjs", covers: "Volcano loop: ordered branch progress, two input-driven laps, continuous banked road and bridge, recovery, shared camera, pause and restart; physical excavation also covered by ballsy-giant" },
  { name: "ballsy", tier: "apps", script: "scripts/smoke-ballsy.mjs", covers: "Two concurrent balls: independent keyboard and standard gamepad slots, ordered native checkpoints, two physically driven laps, pause and disconnect, rematch, shared TV frame, fullscreen and rescue" },
  { name: "netx", tier: "apps", script: "scripts/smoke-netx.mjs", covers: "NetX neighbourhood from the synthetic capture: 55 tagged devices on their rings, 3 collectors with one beam, HUD freshness and counts, filters and search hide devices without editing the document, real 3D click and list selection, Escape, mobile HUD, config-only relay call, Center return" },
  { name: "island", tier: "apps", script: "scripts/smoke-island.mjs", covers: "The Clawblox island from its real capture: 32 parts in one transient scope, nothing authored, the agent drawn moving between ticks, Messages panel, follow and overview, folded phone sheet without horizontal scroll, 4K HUD scale, embed without exit" },
  { name: "island-explorer", tier: "apps", script: "scripts/smoke-island-explorer.mjs", covers: "Read-only island explorer: all categories, tree lineage and expressed genes, individual birds, real 3D picking, document preservation, world switch/empty state and mobile sheet" },
  { name: "island-workspace", tier: "apps", script: "scripts/smoke-island-workspace.mjs", covers: "Rich island workspace: synchronized selection, map, graphical lineage, recorded DNA comparison, replay timeline, individual birds, phone and 4K readability" },
  { name: "island-stream", tier: "apps", script: "scripts/smoke-island-stream.mjs", covers: "Island stream: retained journal catchup/dedup, restored journal generations, instance isolation, stalled stream detection and idle presence" },
  { name: "island-recording-lifecycle", tier: "apps", script: "scripts/smoke-island-recording-lifecycle.mjs", covers: "Quota-degraded live scene, exact bounded archive segments, pause, mobile/tablet layout and idle reader release; synthetic worlds only" },
  { name: "island-world", tier: "apps", script: "scripts/smoke-island-world.mjs", covers: "The island from a real GraphysX world service, model-free: source detection, the hello document as one transient scope with physics paused, 38 parts and 15 movers, invisible walls, Eko followed and drawn moving, rock-impact cubes appearing, actions with their result, phone layout; /observe/image through the sidecar (1088x640 and 320x180 PNGs, not blank); replay of the recording with auto-start, pause, seek to the burst and the action log" },
  { name: "island-living", tier: "apps", script: "scripts/smoke-living-island.mjs", covers: "The living island from a real world service, model-free: five founder trees, a flock and an invisible wind in the viewer with physics paused, birds moved only by the server's frames, the scripted gardener's GatherSeed/Sow/NextGeneration over HTTP (sapling appears, advanced tree rebuilt, actions with their result), follow and overview captures, the gardener's first-person image, phone layout, the operator's world selector swapping back to Mesa under the same page, every recorded frame carrying the birds" },
  { name: "diskx-janitor", tier: "apps", script: "scripts/smoke-diskx-janitor.mjs", covers: "Synthetic Janitor evidence, presentation-only transitions, inventory refresh/retry, root boundaries, absence of report; no live backend" },
  { name: "startup", tier: "core", script: "scripts/smoke-startup.mjs", covers: "renderer and lazy-import failures: accessible recovery page and working retry" },
  { name: "showroom", tier: "core", script: "scripts/smoke-showroom.mjs", covers: "default route: welcome showroom, gated editor, auto-orbit" },
  { name: "revival", tier: "core", script: "scripts/smoke-revival.mjs", covers: "curated/archive/lab separation, interruptible curved discovery, DNA mutation, complete Cuisine meshes, native C# physics composition and mobile navigation" },
  { name: "ux-navigation", tier: "core", script: "scripts/smoke-ux-navigation.mjs", covers: "French collections and scoped counts, preference-preserving search recovery, truthful per-card actions, native NACRE thumbnail, grouped workshops and 44px touch, gallery Tab containment and return focus at 1440/390/320px" },
  { name: "maison", tier: "core", script: "scripts/smoke-maison.mjs", covers: "Complete 24+76 native Phong parts, current day/night visit, three stops per composition, real camera tour/pause/blur/manual/reduced motion, portrait/landscape reachability, source comparison, edited Studio/save/export/reload, foreign world custody and asset-failure retry" },
  { name: "archive-worlds", tier: "core", script: "scripts/smoke-archive-worlds.mjs", covers: "complete Maison/Cuisine with edit-preserving views, Unity atlas, Common Room and six sky.tvm groups with original DDS maps, undoable notes, real CubZ TVA playback and reverse, FlightX keyboard/mobile/blur/exit without authored churn" },
  { name: "flightx", tier: "core", script: "scripts/smoke-flightx.mjs", covers: "Original FlightX TVM geometry and all 51 material groups, original BMP maps/canopy, measured native pipe placement, undoable source/flight poses with material preservation, live controls, local Save/Export/reload and 390/320px simultaneous touch" },
  { name: "flightx-landscapes", tier: "apps", script: "scripts/smoke-flightx-landscapes.mjs", covers: "FlightX slalom and ridge circuit on garage terrain, turns and altitude, touch, records, restart, Studio edits and cold replay" },
  { name: "flightx-modes", tier: "apps", script: "scripts/smoke-flightx-modes.mjs", covers: "Four disclosed modern FlightX forms: free flight, ordered gates, timed looping and three laps; native assets, shared triggers/rules, local records, pause/replay/blur, edited Studio/save/export/reload and 390/320px simultaneous touch" },
  { name: "cubz-menu", tier: "core", script: "scripts/smoke-cubz-menu.mjs", covers: "Eight complete source-actor rotation/open/close/return cycles, source waiting animation, visible-ancestor picking in menu and Studio, diagnostics, exact editable pose copy, save/export/reload, keyboard and compact touch/reduced-motion layouts" },
  { name: "cubz-buttons", tier: "core", script: "scripts/smoke-cubz-buttons.mjs", covers: "All 32 numbered internal keys clicked in the real renderer, actual destination applications, part selections, cameras, JSON pose export, Studio handoff and shared 3D exit in all eight menus" },
  { name: "cubz-studio-framing", tier: "core", script: "scripts/smoke-cubz-studio-framing.mjs", covers: "Closed/opening/opened CubZ at four viewports: real library and cold saved-scene framing, useful subject size and clear margins, exact scene and saved-byte custody, environment decoration excluded and authored floors included" },
  { name: "cubz-storage", tier: "core", script: "scripts/smoke-cubz-storage.mjs", covers: "Eight complete native CubZ variants in one browser, atomic document/catalogue commits, abort after request success, quota rescue, exact copy/update/export/import, legacy preservation and real disk-profile restart" },
  { name: "scene-library-safety", tier: "core", script: "scripts/smoke-scene-library-safety.mjs", covers: "Delayed database reads and save receipts cannot replace or rename later worlds, edits during save stay dirty, duplicate submit guard, exact legacy promotion, recoverable old-tab variants and blocked database rescue" },
  { name: "archive-courses", tier: "apps", script: "scripts/smoke-archive-courses.mjs", covers: "RacinX TVM oval and FlightX Pipe Loop: complete ordered runs, records, replay, touch, Studio edit, cold restore and reimport" },
  { name: "harbor", tier: "apps", script: "scripts/smoke-harbor.mjs", covers: "Dominus harbor deliveries, wrong dock, shores, moving ferries, three timed wins, touch, records, Studio edit, export, cold replay and import" },
  { name: "impact", tier: "apps", script: "scripts/smoke-impact.mjs", covers: "ArduinoGUI cylinder challenges, idle timeouts, falls, wins, records, multitouch, Studio edits, export, cold replay and import" },
  { name: "garage-duel", tier: "apps", script: "scripts/smoke-garage-duel.mjs", covers: "Three physical rival races, wins and losses, isolated times, touch, Studio export, cold two-car replay and reimport" },
  { name: "motor-rally", tier: "apps", script: "scripts/smoke-motor-rally.mjs", covers: "Eight timed garage runs, ramp jump, valley circuit, records, touch, Studio edit, export, cold replay and reimport" },
  { name: "motor-park", tier: "apps", script: "scripts/smoke-motor-park.mjs", covers: "Four recovered vehicles over both DBO and OBJ surfaces, steering contacts, keyboard, touch, reset, Studio edit, export and driving after browser restart" },
  { name: "impreza", tier: "core", script: "scripts/smoke-impreza.mjs", covers: "Native TVM dimensions/materials/hull and wheel alignment, distinct Atmel/RacinX heightfields and 100 rings, RacinX message and chassis matrix, suspension/drive/turn/brake, source drop, blur/reset, Studio/save/export/reload and 390/320px simultaneous touch" },
  { name: "showroom-camera", tier: "core", script: "scripts/smoke-showroom-camera.mjs", covers: "visible wide-to-near arrival, constant-distance idle orbit, manual interruption and reduced motion" },
  { name: "nestor-request", tier: "core", script: "scripts/smoke-nestor-request.mjs", covers: "free-text Nestor request against a loopback provider: disabled field and zero requests without one, card from a provider reply, apply = one attributed commit, undo, explicit refusal shown, forged namespace refused, kinetic blocks stay clickable" },
  { name: "nestor-push", tier: "core", script: "scripts/smoke-nestor-push.mjs", covers: "the Center framed by a host page with the built <graphysx-center>: host handshake enables the field, typed request asked by the host only, Core push lands as an attributed inert card, apply = one commit by that actor and an accepted outcome receipt with its revision and commit, discard = a discarded outcome receipt, stale and while-waiting and forged pushes refused with receipts, no outcome for a typed request, refusal shown" },
  { name: "editor", tier: "core", script: "scripts/smoke-editor.mjs", covers: "editor: library palette, model + texture + behaviour, bloom authoring, exit path" },
  { name: "editor-drafts", tier: "core", script: "scripts/smoke-editor-drafts.mjs", covers: "independent autosave recovery after opening another scene, reload, named save and legacy drafts" },
  { name: "first-creation", tier: "core", script: "scripts/smoke-first-creation.mjs", covers: "Center entry, native creation, named save, resume, editor handoff and mobile layout" },
  { name: "dna-creation", tier: "core", script: "scripts/smoke-dna-creation.mjs", covers: "Welcome mutation, measured twin-seed physics, pause/reset, local variant save/resume, conflicts, Studio edits and compact/reduced-motion layouts" },
  { name: "top20", tier: "deep", script: "scripts/smoke-top20.mjs", covers: "top-20 release: redo, draft recovery, import/copy/slots/palette, shelf personalization, accessible display, touch/gamepad/pause/fullscreen" },
  { name: "standalone", tier: "core", script: "scripts/smoke-standalone.mjs", covers: "?host=standalone: agent API, tool bridge, human editor" },
  { name: "levels", tier: "core", script: "scripts/smoke-levels.mjs", covers: "levels workbench: paint, fill, ASCII round trip, undo, create" },
  { name: "scene-store", tier: "deep", script: "scripts/smoke-scene-store.mjs", covers: "?scene=: stored scene loads, outside agent edits land in the tab" },
  { name: "scene-command-validation", tier: "core", script: "scripts/smoke-scene-command-validation.mjs", covers: "untrusted scene commands: strict ids/types/configs/references, runtime-parity merges, atomic rejection, cumulative budgets" },
  { name: "triggers", tier: "core", script: "scripts/smoke-triggers.mjs", covers: "trigger volumes: enter/exit events, interactions fire, no collision response" },
  { name: "roundtrip", tier: "core", script: "scripts/smoke-roundtrip.mjs", covers: "write-only-state sweep: every settable v2 property set then read back through state/export/reload/object" },
  { name: "rules", tier: "core", script: "scripts/smoke-rules.mjs", covers: "rules layer: ordered checkpoints, laps, sim-time clock, document round-trip, dropped -> resync" },
  { name: "ballz", tier: "apps", script: "scripts/smoke-ballz.mjs", covers: "levels.play(): grid materialises, ball rests, walls stop it, gate + ring fire" },
  { name: "games", tier: "apps", script: "scripts/smoke-games.mjs", covers: "front door: showroom -> Games shelf -> playing a level -> back" },
  { name: "math-lab", tier: "apps", script: "scripts/smoke-math-lab.mjs", covers: "Math Lab page: Browse row opens it, typed blocks drawn by <llmx-stage> with live sliders (v2, v3, v4), invalid block refused whole, address round trip, phone layout, no outside requests" },
  { name: "station", tier: "apps", script: "scripts/smoke-station.mjs", covers: "Nestor VR station page: loads with its own loop, star field drawn, real-time Earth maps and subsolar point, station modules, grey reactors without Core, GPU and orbit payloads accepted or refused, entry scene, satellite screen, zoom caps, dive and return to the Moon, Core cloud map dated and attributed, labelled demo mode, mode buttons, French status without WebXR, enter button hidden, read-only probe, no outside requests" },
  { name: "slime-lab", tier: "apps", script: "scripts/smoke-slime-lab.mjs", covers: "Slime lab page: French notice off the headset, a click throws and paints slab, ground and discs with drips, slingshot stand-in with its dotted path, wipe; slime that goes on flowing: the Coulées row, a seeded splat on the slab whose drop is drawn 42 s later where flow.ts says (picture read back inside and around it), no piece added, the splat covering where its drip starts (picture read back with and without the drips), nothing on the ground, inside the rim on a disc; then hands placed joint by joint, open or closed into a fist: dip and sticky blob, thread to the pot; the grip: slime on an open hand kept through a whip, a hand read closed on its third frame squeezes its blob and keeps it through a whole swing and an opening at rest, throws it once as it opens in full swing at the swing's speed, a fist scoops in the pot, an opening read late throws as fast, a closed hand lost in full swing has thrown, one lost on its back-swing and seen again open in full swing throws on its third frame back, one lost at rest keeps its blob and still has it when it comes back open at the pace of a reach; the two-handed slingshot: a handle sunk in each side of the ball, a grip off the handles takes nothing, one hand only lobs, two hands draw it fully, the hand that lets go of its handle keeps its own blob, a hand lost for a blink keeps its grip, lost hands and a twitch never fire; then a seeded night of marmots in three rounds: a blob on the gong starts the countdown and sends the discs down, the first round opens only the three near burrows with two marmots at most, a hit scores its burrow with either launcher, an untouched marmot escapes, the pause names the next round and a throw keeps it waiting, the gong opens five burrows then all seven with three marmots out together, the dawn adds up glows and moons and keeps the best night on the device, a second night left alone ends after a minute without a throw; the hill that lights up through that night: dark on a device that never played, a marmot hit lights one mushroom by its burrow in the slime's colour (three for the golden one) and the device keeps it at once, the foot then the side then the ridge as the rounds open them, the moon as each round's clock, a dawn that warms the sky, sets the moon and makes what is lit pulse, nothing put out by a night without a throw; then the same device again: a reload finds the hill, a hill with all 168 lights is read back whole and costs three draw calls more than a dark one, ?colline=essai starts dark and writes nothing, ?colline=pleine shows every light and writes nothing, ?colline=neuve puts the device's hill out once and leaves the record, storage cut short, of another version or damaged still gives a hill to play; then a second page with ?prise=fouet, the first lab's whip: a back-swing neither throws nor arms, a forward swing releases once as the hand slows, out of a fist too, blob kept through lost tracking; no outside requests" },
  { name: "cyber-race", tier: "apps", script: "scripts/smoke-cyber-race.mjs", covers: "Cyber Race page: Games shelf row opens it, pad menu starts a race, a full film run reaches GAME OVER, no film requests online, Quit returns to the front door" },
  { name: "archive-cup", tier: "apps", script: "scripts/smoke-archive-cup.mjs", covers: "nine-round campaign: persistent unlocks, medal totals, personal ghost, return to standings" },
  { name: "overlay", tier: "apps", script: "scripts/smoke-overlay.mjs", covers: "2D overlay layer: off by default, one shared loop, draws over 3D, round-trips" },
  { name: "surfaces", tier: "apps", script: "scripts/smoke-surfaces.mjs", covers: "generative surfaces: off by default, one shared loop (surfaceRedraws tracks frames), scene data round-trip, retune + remove" },
  { name: "archive-levels", tier: "apps", script: "scripts/smoke-archive-levels.mjs", covers: "recovered BallZ arenas: census fidelity, containment, reachable, completable" },
  { name: "spiral", tier: "apps", script: "scripts/smoke-spiral.mjs", covers: "Skybox Spiral port: composes, ball rests, movers move, markerless light, completable, round-trips" },
  { name: "world1", tier: "apps", script: "scripts/smoke-world1.mjs", covers: "World1 exact five-part triangle assembly, actual offset holes, player-driven descent and elevator ride to the finish, material groups and roundtrip" },
  { name: "world1-studio", tier: "apps", script: "scripts/smoke-world1-studio.mjs", covers: "Direct Archives entry to World1 Studio, exact loaded colliders, named edit, cold save and restored animated elevator" },
  { name: "iss", tier: "apps", script: "scripts/smoke-iss.mjs", covers: "ISS Live: fixture TLE + injected clock — marker on the station shell, propagated orbit/ground splines, real arc per 10 min, stale and error panels honest" },
  { name: "vehicles", tier: "apps", script: "scripts/smoke-vehicles.mjs", covers: "Archive Garage: recovered meshes register, ship in dist, and resolve" },
  { name: "model-recentre", tier: "apps", script: "scripts/smoke-model-recentre.mjs", covers: "A model remains centred on its entity origin and fits at three fitSize values" },
  { name: "playgrounds", tier: "apps", script: "scripts/smoke-playgrounds.mjs", covers: "Nature Lab playgrounds: preset fidelity, fields do work, mass-independent attraction" },
  { name: "milkyway", tier: "apps", script: "scripts/smoke-milkyway.mjs", covers: "Voie Lactee: recovered radii and rates, retrograde Moon, textures fetch 200" },
  { name: "buildings", tier: "apps", script: "scripts/smoke-buildings.mjs", covers: "Maison massing model: archive transforms exact, recovered lamps, storey toggle" },
  { name: "media", tier: "apps", script: "scripts/smoke-media.mjs", covers: "media library: datalake browse/import, in-browser OBJ conversion, editor Media tab + dialog" },
  { name: "physics", tier: "apps", script: "scripts/smoke-physics.mjs", covers: "physics migration baseline: contacts, fixed-step schedules, sleep/wake, teardown/reload" },
  { name: "joints", tier: "apps", script: "scripts/smoke-joints.mjs", covers: "scene-authored fixed/revolute/rope joints: motion, bridge parity, patch, undo, export/reload" },
  { name: "ev3-lab-scene", tier: "apps", script: "scripts/smoke-ev3-lab-scene.mjs", covers: "EV3 scene composition, seven construction families and mission zones, public steering/rules, gripper/launch interactions, materials and round-trip" },
  { name: "ev3-lab-drive", tier: "apps", script: "scripts/smoke-ev3-lab-drive.mjs", covers: "First Drive CAD, wheels and workbench; arrival UI, real red/blue crossings, held-Go success, native touch capture/release and scoped context menus" },
  { name: "ev3-lab-program", tier: "apps", script: "scripts/smoke-ev3-lab-program.mjs", covers: "Simple block authoring, measured Stop explanation, limits/undo, real-time and deterministic success, repeated physical/visual turns and 320/390 portrait completion" },
  { name: "ev3-programs", tier: "apps", script: "scripts/smoke-ev3-programs.mjs", covers: "KidX named programs: save/reload/replay, update/copy/delete, unsaved edits and storage failure" },
  { name: "ev3-program-layout", tier: "apps", script: "scripts/smoke-ev3-program-layout.mjs", covers: "KidX saved programs at 1280x720: touch targets, overflow, keyboard focus trap, Escape and focus restoration" },
  { name: "ev3-program-layout-compact", tier: "apps", script: "scripts/smoke-ev3-program-layout-compact.mjs", covers: "KidX saved programs at 800x480, 320x844 and 390x844: desktop-to-compact resize, touch targets, overflow, keyboard focus trap, Escape and focus restoration" },
  // Preserve all KidX assertions in independent journeys; the combined scripts exceeded
  // the existing ten-minute bound on the Linux software-WebGL runner (run 34604715964).
  { name: "kidx-missions-start", tier: "apps", script: "scripts/smoke-kidx-missions-start.mjs", covers: "First French mission: arrival guidance, real block controls and physical completion" },
  { name: "kidx-missions-turns", tier: "apps", script: "scripts/smoke-kidx-missions-turns.mjs", covers: "French left/right missions: ordered block controls and real physical turns" },
  { name: "kidx-missions-checkpoints", tier: "apps", script: "scripts/smoke-kidx-missions-checkpoints.mjs", covers: "Delivery and return missions: real routes and mandatory checkpoints" },
  { name: "kidx-workshop-reader", tier: "apps", script: "scripts/smoke-kidx-workshop-reader.mjs", covers: "LEGO catalog, PDF input/rendering, paging/zoom, reading progress and rejected malformed normals" },
  { name: "kidx-workshop-track3r", tier: "apps", script: "scripts/smoke-kidx-workshop-track3r.mjs", covers: "TRACK3R: native CAD normals, steps/highlights, explode/reassemble, rotate/zoom, resume and responsive controls" },
  { name: "kidx-workshop-spike3r", tier: "apps", script: "scripts/smoke-kidx-workshop-spike3r.mjs", covers: "SPIK3R: native CAD normals, steps/highlights, explode/reassemble, rotate/zoom, resume and responsive controls" },
  { name: "kidx-challenges-mechanical", tier: "apps", script: "scripts/smoke-kidx-challenges-mechanical.mjs", covers: "Reverse parking and cargo: real motor movement, cargo physics, stop, reset and achievements" },
  { name: "kidx-challenges-distance-ramp", tier: "apps", script: "scripts/smoke-kidx-challenges-distance-ramp.mjs", covers: "Distance-triggered return and physical ramp climb, checkpoints, stop and reset" },
  { name: "kidx-challenges-color-touch", tier: "apps", script: "scripts/smoke-kidx-challenges-color-touch.mjs", covers: "Color/contact sensors cause real reverse journeys; checkpoints, stop, reset and achievements" },
  { name: "kidx-interactive-program", tier: "apps", script: "scripts/smoke-kidx-interactive-program.mjs", covers: "Nested programs, save/reload, actual physical step/pause/resume and mission completion" },
  { name: "kidx-interactive-drive", tier: "apps", script: "scripts/smoke-kidx-interactive-drive.mjs", covers: "Sound, low-power keyboard reverse, LCD meters, keyboard release, emergency stop and compact controls" },
  { name: "kidx-interactive-construction", tier: "apps", script: "scripts/smoke-kidx-interactive-construction.mjs", covers: "CAD insertion, French Nestor controls, two-browser build handoff, 3:1 gears and compact layouts" },
  { name: "kidx-guidance-arrival", tier: "apps", script: "scripts/smoke-kidx-guidance-arrival.mjs", covers: "Arrival reading time, non-attempt physics frame, 320/390/800 layouts, focus and laboratory hints" },
  { name: "kidx-guidance-attempt", tier: "apps", script: "scripts/smoke-kidx-guidance-attempt.mjs", covers: "Child-authored blocks, exploration, real attempt/review, completion, retry and held-drive guidance" },
  { name: "kidx-guidance-laboratory", tier: "apps", script: "scripts/smoke-kidx-guidance-laboratory.mjs", covers: "Sensor mission laboratory handoff, empty saved slot, example/run, compact reachability and stop" },
  { name: "kidx-debrief-review", tier: "apps", script: "scripts/smoke-kidx-debrief-review.mjs", covers: "Measured short journey, four viewports, reachable dialog controls, progressive hints, frozen physics/time, focus and immutable last attempt" },
  { name: "kidx-debrief-turns", tier: "apps", script: "scripts/smoke-kidx-debrief-turns.mjs", covers: "New attempt clears the old report, immediate stop, unplayed blocks, actual red crossings and turns, block selection and measured direction" },
  { name: "kidx-debrief-outcomes", tier: "apps", script: "scripts/smoke-kidx-debrief-outcomes.mjs", covers: "Physical success and footprint overlap, unused instructions, reset, six stationary blocks, bounded map labels, Drive/exit disposal and advanced-mission scope" },
  { name: "ballz18-sky", tier: "apps", script: "scripts/smoke-ballz18-sky.mjs", covers: "exact authored 2048px BallZ18 sky: release manifest, six SHA-256 hashes, decode, orientation, scene application" },
  { name: "scenenet-xml", tier: "apps", script: "scripts/smoke-scenenet-xml.mjs", covers: "SceneNET v1.0/v1.1/v1.2/split-enum import-export-import, deterministic XML, structured loss warnings, ambiguity rejection, editor download" },
  { name: "inline-mesh", tier: "core", script: "scripts/smoke-inline-mesh.mjs", covers: "reviewed indexed mesh/UV/RGBA authoring, replace/undo/redo/reload, atomic rejection, exact colliders, shared inverse and viewer authority" },
  { name: "mesh-authoring", tier: "core", script: "scripts/smoke-mesh-authoring.mjs", covers: "extrusion/revolution/sweep through reviewed Apply, explicit bounded object context, tuple and texel edits, GPU buffers, undo/redo/reload, atomic refusal and shared inverse/authority" },
  { name: "mesh-colliders", tier: "apps", script: "scripts/smoke-mesh-colliders.mjs", covers: "scene-native model colliders: Great Slide trimesh, dynamic convex hull, rejection, bridge + round-trip" },
  { name: "great-slide", tier: "apps", script: "scripts/smoke-great-slide.mjs", covers: "Great Slide gravity run: Games launch, exact collider gate, subject controls, checkpoints, results, replay + return" },
  { name: "map1", tier: "apps", script: "scripts/smoke-map1.mjs", covers: "Map 1 gravity descent: Games launch, exact recovered collider, halfway gate, results, replay + return" },
  { name: "level1-2011", tier: "apps", script: "scripts/smoke-level1-2011.mjs", covers: "Level1 2011 at 1:1: largest mesh under scene envelope, exact trimesh, two gates in order, results, replay + return" },
  { name: "suzanne-machinery", tier: "apps", script: "scripts/smoke-suzanne-machinery.mjs", covers: "Suzanne machinery: eight vendored meshes, moving convex colliders, exact 12-point route, completable" },
  { name: "suzanne1", tier: "apps", script: "scripts/smoke-suzanne1.mjs", covers: "Suzanne 1 ASCII arena: archive census, dynamic walls, piston moves, completable over 3 laps, round-trips" },
  { name: "suzanne2", tier: "apps", script: "scripts/smoke-suzanne2.mjs", covers: "Suzanne 2 ASCII/XML arena: archive census, vendored meshes, moving piston, any 2 of 15 rings, round-trip" },
  { name: "day-night", tier: "apps", script: "scripts/smoke-day-night.mjs", covers: "scene-native archive atmosphere: source curves, authored sky/HDRI endpoints, deterministic pause/step, round-trip" },
  { name: "archive-host-recovery", tier: "apps", script: "scripts/smoke-archive-host-recovery.mjs", covers: "Both Scene3D Suzanne CubX actors at their source marks, native TVA matrices in the live renderer, Room2 archive entry with native TV3D teapot and source maps, exact saves and cold Studio reopening" },
  { name: "meshlight", tier: "apps", script: "scripts/smoke-meshlight.mjs", covers: "meshlight.shade: vendored HLSL, compiled parallax/Lyon translation, exact Room 2 maps, live patch + round-trip" },
  { name: "ppl", tier: "apps", script: "scripts/smoke-ppl.mjs", covers: "ppl.shade: exact HLSL + ball normal, compiled parallax/Lambert translation, active ring binding, live patch + round-trip" },
  { name: "level3", tier: "apps", script: "scripts/smoke-level3.mjs", covers: "Archive Level 3 v2: exact ASCII catwalk census, Alien02 catch floor, NightSky, LINE gates, three laps, round-trip" },
  { name: "product-assets", tier: "core", script: "scripts/audit-product-assets.mjs", covers: "release completeness: every /assets URL a product-reachable module names ships in the production manifest, with a reasoned allowlist" },
  { name: "results-browser", tier: "deep", script: "scripts/smoke-results-browser.mjs", covers: "results through the product: no request at all without a store, token-gated submission, leaderboard read + rendered panel with legible text and trust label, rival ghost download and playback" },
  { name: "asset-guard", tier: "core", script: "scripts/smoke-asset-guard.mjs", covers: "asset-guard fixtures: a missing asset fails, a registered asset passes, base paths/globs/templates/externals are classified, type-only vs runtime edges" },
  { name: "previews", tier: "core", script: "scripts/audit-previews.mjs", covers: "preview registry: every workshop harness is registered, and every mountable one uses the shared renderer and the shared frame loop" },
  { name: "store-auth", tier: "deep", script: "scripts/smoke-store-auth.mjs", covers: "store auth: token gate on writes + datalake, CORS allowlist, tokenless compat mode" },
  { name: "live-sessions", tier: "deep", script: "scripts/smoke-live-sessions.mjs", covers: "live sessions: owner + remote editor + agent on one scene, incremental attributed ops, roles, duplicates, conflicts, reconnect/resume/resync, teardown" },
  { name: "live-sessions-browser", tier: "deep", script: "scripts/smoke-live-sessions-browser.mjs", localOnly: true, longDeadline: true, covers: "live sessions through the product: observer boundary, scene-native AgentX presence, Nestor accepted-operation reaction, reconnect and cleanup" },
  { name: "live-sessions-security", tier: "deep", script: "scripts/smoke-live-sessions-security.mjs", covers: "live session security: fail-closed without a store token, cross-session + forged credentials, expired/revoked invites, origin rejection, one-shot stream tickets, payload/rate caps, concurrent burst consistency, token-leak audit" },
  { name: "live-undo", tier: "deep", script: "scripts/smoke-live-undo.mjs", covers: "collaborative undo: inverse operations appended not rewound, refusal when a later actor touched the same entities, own-operation-only, parent/child restore, non-invertible refusal, viewer denial" },
  { name: "results", tier: "deep", script: "scripts/smoke-results.mjs", covers: "results: persistent bests, compatibility-separated leaderboards with client-attested trust labels, deterministic ordering and bounds, shared ghost round-trip, and refusal of desynced/incomplete/implausible/oversized/unsorted submissions" },
  { name: "dna", tier: "apps", script: "scripts/smoke-dna.mjs", covers: "DNA forest: deterministic genome drift, preset fidelity, node-level (no browser)" },
];

// Validate the requested coverage before the runner takes the lock, clears artifacts or
// starts a child. A misspelled tier used to select no smokes and still report success.
export function resolveVerifyOptions(args, env = process.env) {
  const { values } = parseArgs({
    args,
    options: {
      tier: { type: "string" },
      shard: { type: "string" },
      checks: { type: "string" },
      base: { type: "string" },
      "no-build": { type: "boolean", default: false },
      wait: { type: "boolean", default: false },
      resume: { type: "boolean", default: false },
      "force-lock": { type: "boolean", default: false },
      "gpu-receptions": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
    strict: true,
    allowPositionals: false,
  });
  const availableTiers = new Set(VERIFY_SMOKES.map((smoke) => smoke.tier));
  const tiers = values.tier === undefined ? null : new Set(values.tier.split(",").map((tier) => tier.trim()));
  if (tiers && [...tiers].some((tier) => !availableTiers.has(tier))) {
    throw new Error(`--tier must name one or more of: ${[...availableTiers].join(", ")}; received ${JSON.stringify(values.tier)}.`);
  }

  const externalBase = values.base ?? (env.SMOKE_BASE || null);
  if (values.resume && (externalBase || values["no-build"] || env.CI)) {
    throw new Error("--resume is for local verification of its own build, without --base, SMOKE_BASE, --no-build or CI.");
  }
  if (externalBase !== null) {
    let url;
    try { url = new URL(externalBase); } catch { /* Report the option, without echoing credentials. */ }
    if (!url || !["http:", "https:"].includes(url.protocol)) {
      throw new Error("--base / SMOKE_BASE must be an absolute HTTP(S) URL.");
    }
  }
  const shard = values.shard === undefined ? null : parseVerifyShard(values.shard, VERIFY_SMOKES.length);
  if (values.checks !== undefined && (tiers || shard || externalBase)) {
    throw new Error("--checks cannot be combined with --tier, --shard or an external base.");
  }
  const checks = values.checks === undefined ? null : new Set(values.checks === "none" ? [] : values.checks.split(","));
  if (checks && [...checks].some((name) => !VERIFY_SMOKES.some((smoke) => smoke.name === name))) {
    throw new Error("--checks must contain registered smoke names, or the explicit value none for static checks only.");
  }
  if (shard && (tiers || externalBase)) {
    throw new Error("--shard cannot be combined with --tier or an external base; shards partition the complete local inventory.");
  }
  const smokes = shard
    ? planVerifyShards(VERIFY_SMOKES, shard.count)[shard.index - 1].smokes
    : VERIFY_SMOKES.filter((smoke) => checks ? checks.has(smoke.name) : !tiers || tiers.has(smoke.tier));
  return {
    smokes,
    shard,
    checks,
    tiers,
    externalBase,
    noBuild: values["no-build"],
    wait: values.wait,
    resume: values.resume,
    forceLock: values["force-lock"],
    gpuReceptions: values["gpu-receptions"],
    help: values.help,
    fullRelease: !shard && !externalBase && !values["no-build"] && smokes.length === VERIFY_SMOKES.length,
  };
}
