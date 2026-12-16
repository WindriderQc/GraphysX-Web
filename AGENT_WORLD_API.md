# GraphysX Agent World API v2

GraphysX exposes a renderer-independent scene contract at `window.__GRAPHYSX__`. An AI agent can create a world, place reusable 3D prefabs, edit with atomic command batches, collaborate through revision-guarded actor commits, inspect serializable state, control deterministic time, and persist snapshots without manipulating Three.js objects.

Open **Build With Agent World API** from the home screen, or call `window.__GRAPHYSX__.open()`.

## Human UI parity

The visible **World Editor** and `window.__GRAPHYSX__` are two interfaces over one runtime. A person can select entities from the outliner; create primitives, semantic agent participants, groups, lights, recovered models, and splines; add static, dynamic, or kinematic physics; load a starter containing editable constraints; choose recovered textures; edit transforms, materials, hierarchy, tags, interactions, and behaviors; remove entities; and save or restore named snapshots. Starter worlds, prefabs, pause, deterministic step, undo, and clear remain available as direct controls.

The **Advanced JSON Workbench** completes the parity surface. It accepts a full `graphysx.agent-world/v2` document, an atomic command array, or a revision-guarded actor change set. The editor does not keep a separate UI scene model: every button calls the same validated runtime method and produces the same revision, receipt, event, rollback, and error an agent receives.

Selection is shared too. A person can click an entity directly in the 3D viewport or its outliner row; an agent can call `gx.select(["entity-id"])`. The same stable selection opens the inspector and attaches snapped move, rotate, or scale handles. Dragging a handle commits an ordinary validated `update()` on release. Use W/E/R to switch tools and choose world or local space from the compact toolbar.

This means a collaboration can move in either direction without conversion:

```js
// A person creates or edits an entity in the World Editor.
const crate = gx.query({ ids: ["shared-crate"] })[0];

// An agent continues from the exact UI-authored revision.
gx.update(crate.id, { tags: [...crate.tags, "reviewed-by-agent"] });

// The outliner and inspector immediately show the agent's edit.
```

`query()`, `state()`, and `observe()` expose current transform, material, geometry, light intensity/distance, shadows, physics and velocity, path summary, model loading status, behaviors, interactions, hierarchy, tags, and visibility. Use `export()` when the full spline points or complete portable definition are needed.

## Portable world files

Original triangle geometry is a portable `type: "mesh"` entity: `mesh.positions` (flat xyz),
`mesh.indices` (zero-based CCW triples), optional `normals`, `uvs`, `groups` and PBR `materials`.
`spawn.meshBuild` (or `update.patch.meshBuild`) generates these same buffers by extrusion,
revolution or sweep. `update.patch.meshEdits` changes fixed tuple ranges; a positions `delta`
moves vertices relative to their current coordinates. `pixelEdits` changes texture rectangles,
optionally in one face-material slot. `update` with `patch.mesh` still replaces the complete
buffers as one undoable edit. Custom textures
use the existing material path with `{ id: "inline", pixels: { width, height, rgba } }`; RGBA
bytes are bottom row first, with the same repeat/offset/rotation controls as curated textures.
Textured meshes require UVs. Physics uses explicit convex-hull or static trimesh, never auto.
See [generative mesh](docs/GENERATIVE_MESH.md) for complete shapes and limits; the published
world vocabulary carries the validator's exact fields, resource caps and a working example.

The visible editor's **Download JSON** button writes the complete current `graphysx.agent-world/v2` document as `<world-id>.graphysx.json`. **Import JSON / XML** reads that format or migrates an archived GraphysX serializer XML scene into the same validated v2 runtime. Unsupported custom meshes remain labeled visible proxies and the import reports conversion warnings instead of silently inventing assets. Files are limited to 5 MB in the browser UI.

**Legacy XML** is a compatibility export, not a second lossless format. It emits deterministic flat `Scene3D` v1.2 XML for boxes, spheres, cylinders, cones, and planes, preserving position/rotation/scale, visibility, known texture names, and basic static/dynamic/kinematic physics. Geometry dimensions are visibly preserved by baking them into legacy Scale. The result includes structured warnings for omitted environments, rules, joints, PBR material fields, unsupported entity kinds, and other loss. Duplicate v2 IDs and hierarchy are rejected because SceneNET has no stable ID or parent field; they are never silently renamed or flattened.

The API equivalents are `gx.export()`, `gx.create(definition)` (or `gx.load(definition)`), `gx.importLegacyXml(xml, options)`, and `gx.exportLegacyXml(optionalDefinition)`. The last returns `{ ok, value: { xml, format, sourceEntityCount, exportedEntityCount, omittedEntityIds, warnings } }`; use v2 JSON whenever full fidelity is required.

## External agent bridge

`window.__GRAPHYSX_AGENT_BRIDGE__` is a lightweight adapter for agent hosts that prefer discoverable async tools over direct calls. It wraps the exact same World API and named-level API; it is not a second runtime.

```js
const bridge = window.__GRAPHYSX_AGENT_BRIDGE__;
const manifest = bridge.manifest();

await bridge.call("levels.region", "moon-base", { x: 0, y: 0, width: 8, height: 8 });
await bridge.call("select", ["shared-crate"]);

const unsubscribe = bridge.subscribe((event) => {
  console.log(event.type, event.state.revision);
});
```

The manifest uses `graphysx.agent-tool-bridge/v1` and describes every callable path on the World API — all 90 of them, `rules.*`, `media.*`, `levels.*`, and the constant contract identifiers included, 43 mutating — whether it mutates state, positional-array arguments, schemas, coordinate convention, and available transports. `request()` accepts a structured request and always returns a structured success/error response.

"Every callable path" is machine-checked, not aspirational: `bridge.audit()` walks the live API and returns `{ missing, extra }` against the manifest. Both empty means full parity; a drift is reported, never thrown.

Same-origin frames and browser integrations can also use `window.postMessage`:

```js
window.postMessage({
  schema: "graphysx.agent-tool-request/v1",
  id: "observe-1",
  method: "observe",
  args: [{ tag: "interactive" }]
}, window.location.origin);
```

Responses use `graphysx.agent-tool-response/v1`. World changes are published as `graphysx.agent-tool-event/v1` messages and as the `graphysx:agent-world-state` DOM event. The message transport accepts same-origin callers only; direct `bridge.call()` is simplest for code already running inside GraphysX.

### External process / LLM tool host

Codex and Claude Code can now use the same native API through the local MCP adapter, attached to an actual visible tab rather than an extra headless world. See [GraphysX MCP](docs/GRAPHYSX_MCP.md) for setup, tool discovery, revision guards and visual capture. The JSON Lines adapter below remains available for existing callers.

`tools/graphysx-agent-stdio.mjs` is the small out-of-browser adapter. It launches one Playwright-hosted GraphysX page and forwards the same structured bridge requests over JSON Lines. `--stdio` keeps one agent-owned world session alive across many calls; there is no second scene model or server protocol.

```bash
# Discover tools from a running GraphysX development server.
npm run agent:manifest -- --url http://127.0.0.1:4177/

# Keep one world alive; send one request per stdin line.
npm run agent:stdio -- --url http://127.0.0.1:4177/
```

Each input line is a `graphysx.agent-tool-request/v1` object such as `{"id":"observe-1","method":"observe","args":[{"tag":"physics"}]}`. Each output line is the ordinary structured response, which is easy to wrap as an LLM tool, MCP server, shell process, or test harness.

## Fastest start

For a useful scene immediately, list the curated starter worlds and load one. A starter is only a convenient composition of regular v2 lights and prefabs, so every generated entity stays editable, queryable, and exportable.

```js
const gx = window.__GRAPHYSX__;

gx.starters();
gx.loadStarter("glow-garden");
```

Available starters include `prefab-plaza` (43 entities), `glow-garden` (45), `signal-outpost` (41), the playable `signal-trail` (45), `constraint-workshop` (9), and `physics-sketchbook` (16). Constraint Workshop demonstrates fixed, revolute/hinge, and rope joints as ordinary v2 data; the sketchbook demonstrates textured ramps, mass, restitution, collision, impulse interaction, coordinates, orbit, and a visible semantic agent. Pass `{ id, label }` as the optional second argument when the new world needs application-specific identity.

`gx.textures()` discovers the eleven stable recovered texture IDs, their source family, browser URL, usage guidance, and repeat defaults. A material stores the stable ID plus repeat, offset, and rotation so world files remain readable and portable.

```js
gx.spawn({
  id: "measured-ramp",
  type: "box",
  geometry: { width: 8, height: 0.4, depth: 3 },
  transform: { position: [0, 2, 0], rotationDegrees: [0, 0, -12] },
  material: {
    color: "#ffffff",
    roughness: 0.7,
    texture: { id: "checker", repeat: [4, 2], offset: [0, 0], rotationDegrees: 0 }
  },
  physics: { mode: "static", material: "ground" }
});
```

Stable texture IDs are `checker`, `green-grid`, `abstract-cubes`, `two-way`, `eroded-metal`, `rusted-metal`, `marble`, `wood-floor`, `worn-wood`, `earth`, and `spheres`. When an asset store is running, `textures()` and `assets()` also list everything imported through the media library (below) under `category: "imported"`, usable by the same `{ id }` reference.

### Curated HDR image lighting

`gx.hdris()` lists the five bundled 1K reflection environments, including stable ID,
description, author, Poly Haven source, resolution, and CC0 license. They are vendored release
assets: a scene never depends on a third-party request at runtime.

```js
const looks = gx.hdris();
// studio-small-08, studio-garden, overcast-soil, lilienstein, vignaioli-night

gx.transaction([{
  op: "set-environment",
  environment: {
    ...gx.export().environment,
    lighting: {
      source: "hdri",
      hdri: "lilienstein",
      intensity: 1.15,
      yawDegrees: -25,
      backgroundIntensity: 1,
      backgroundBlur: 0
    }
  }
}]);
```

HDRI lighting is reflection-only. The selected `environment.sky` remains the visible backdrop,
and yaw/intensity remain ordinary scene data. The available looks are **Studio Small 08**
(softbox), **Sunlit Courtyard** (crisp midday), **Diffuse Overcast** (low-contrast material
inspection), **Golden Meadow** (warm sunset), and **Rainy Night** (mixed artificial light).
Unknown IDs are rejected before the document changes.

## Media library: import your own textures, models, and sounds

Native glTF 2.0/GLB is also available directly through model assets with
`format: "gltf"` and a stable `url`. It preserves PBR maps and supports bundled
KTX2/Basis and meshopt decoding. Optional `lightmap: {url, intensity?}` uses
`TEXCOORD_1`; `instances` contains up to 2,048 local position/rotationDegrees/scale
transforms; `lods: [{url, distance}]` provides up to three lower-detail models with
increasing distances and hysteresis. The batch is one selectable entity. Native
visual models use separate primitive physics proxies. The existing media-import
conversion path remains available. See [NACRE / Quest 3](docs/QUEST3_SHOWCASE.md)
for the complete contract, reproducible asset preparation and limits.

On a browser host, `observe().diagnostics` / `state().diagnostics` expose observed
frame intervals, CPU submission time and rendering resource counts. Headless hosts
report `null`; GPU time, memory bytes and compositor drops are not measured.

`media` is the runtime import path. It is backed by the same store server that holds shared
scenes (`npm run serve:scenes`, port 8788), which also fronts a configurable **datalake** —
a local media folder configured with `GRAPHYSX_DATALAKE_DIR` (disabled when unset), browsable and
importable at runtime. No rebuild, no registry edit: an import is immediately listed by
`assets()`/`textures()`, resolvable from scene documents, and visible in the editor's
library (Media tab, plus Textures/Models for its kind).

Unlike the rest of the surface, `media` methods that talk to the store are **async**.
Offline (no store answering), `status().online` is `false` and the library holds built-ins only.

```js
const gx = window.__GRAPHYSX__;

gx.media.status();                     // { online, storeUrl, datalake, count }
await gx.media.browse("StockRoom");    // one folder level: { folders, files }
await gx.media.import("StockRoom/Grass.jpg");          // copy + register a texture
await gx.media.import("StockRoom/Airplane/airplane.3ds"); // convert + register a model
await gx.media.refresh();              // re-pull the manifest (idempotent)
gx.media.list("texture");              // local mirror of the store manifest

// an import is ordinary vocabulary immediately:
gx.update("floor", { material: { texture: { id: "grass" } } });
gx.spawn({ id: "plane-1", type: "model", asset: { id: "airplane", fitSize: 8 } });
```

An imported image also doubles as a landform: `media.terrainHeights(id, samples?)` decodes
it into a normalized `{ samples, heights }` grid (luminance, min→0 max→1, default 129²)
that goes straight into a terrain entity's inline `terrain.heights` — the landform then
travels with the document instead of referencing the store. The editor exposes this as the
⛰ action on Media-tab texture cards.

```js
const grid = await gx.media.terrainHeights("height");   // an imported heightmap JPG
gx.spawn({ id: "hills", type: "terrain", terrain: { heights: grid.value.heights, size: 120, heightScale: 9 } });
```

A folder of six cube faces imports as a **sky set**, usable through `environment.sky`
exactly like a curated one:

```js
await gx.media.importSky("StockRoom/Sky/ClearBlue");  // -> { id: "clearblue", ... }
await gx.media.importSky("StockRoom/Sky");            // loose Clouds_*.dds -> id "clouds"
gx.load({ ...gx.export(), environment: { ...gx.export().environment, sky: "clouds" } });
```

Both datalake conventions are accepted, and they do **not** map the same way: a
directional set (`left/right/up/down/front/back`, the TV3D archive folders) applies the
archive's left/right axis swap, while an axial set (`*_PosX` … `*_NegZ`, DDS included) is
already named by WebGL axis and maps straight through. Matching is case-insensitive and
ignores `Thumbs.db`; a folder missing any of the six faces is refused outright rather than
registering a sky that would fail later inside the cube loader. DDS faces CPU-decode to
PNG on the way in, and the fog tint (`horizonColor`) is sampled from the front face unless
you pass one — fog of the wrong colour is what fights a skybox.

Faces are stored as ordinary texture records tagged with set metadata, so a sky costs the
store no new asset kind, and an imported set carries explicit face URLs instead of the
`basePath` the release manifest scrapes — it is therefore *structurally* unable to leak
into a production bundle. `id` defaults to a slug of the folder (or the shared file prefix
for a loose set); pass `{ id, label, horizonColor }` to override.

Textures and sounds are copied server-side as-is (PNG/JPG/GIF/BMP/WebP load directly; DDS
is stored but needs converting before it can be applied). Foreign model formats —
**OBJ, GLTF, GLB, FBX, STL, 3DS** — are fetched into the browser, converted with three.js
loaders to the runtime's one model format (`graphysx-mesh-json`), textures baked to PNG
files alongside, and uploaded. `.tvm`/`.x` still need the offline workshop tooling.
`media.register({ fileName, kind, data })` stores raw data directly (the editor's drag-drop
upload uses it); `media.remove(id)` deletes an import from the store and the registries.

Imported media lives in the store (`.graphysx-store/assets/`), not in the static bundle —
production deploys without a store simply do not list it.

## Primitives, agents, archive models, splines, and physics

The old XML-era GraphysX scene builder distinguished primitive/custom meshes from physical primitive/custom meshes and carried mass, Newton material, transform, and mesh-controlled state. The v2 agent contract keeps those meanings as optional properties on one JSON entity instead of restoring the old serializer classes.

`assets()` lists complex models that are already converted and loadable. A model may also use a same-origin `asset.url` with `format: "graphysx-mesh-json"`.

```js
gx.assets();

gx.spawn({
  id: "archive-cottage",
  type: "model",
  asset: { id: "port-cottage", fitSize: 5.5 },
  geometry: { width: 5, height: 4, depth: 4 }, // default/auto physics box
  transform: { position: [-4, 2, 0] },
  physics: { mode: "static", material: "wall" }
});

gx.spawn({
  id: "exact-slide",
  type: "model",
  asset: { id: "archive-slide-large", fitSize: 52.7337 },
  physics: { mode: "static", material: "ground", collider: "trimesh" }
});

gx.spawn({
  id: "moving-model",
  type: "model",
  asset: { id: "archive-slide-large", fitSize: 3 },
  transform: { position: [0, 12, 0] },
  physics: { mode: "dynamic", mass: 1, collider: "convex-hull" }
});

gx.spawn({
  id: "ball",
  type: "sphere",
  geometry: { radius: 0.6 },
  transform: { position: [3, 7, 0] },
  physics: {
    mode: "dynamic",
    mass: 1.4,
    material: "ball",
    restitution: 0.7,
    linearVelocity: [-1, 0, 0]
  }
});
```

### Recovered model material slots

A loaded `model` reports `materialSlots` through `query()` and `state()`. Each slot is one
exact mesh/material assignment with a stable ID, source-map presence, recovered material
class (`phong`, `standard`, or `physical`), semantic role, current values, override state,
and any related assignments that repeat the same recovered material name/map. Related
assignments are reported for context; an edit remains local to the addressed slot.

Use `modelMaterialOverrides` instead of the generic entity `material` patch:

```js
const impreza = gx.query({ ids: ["garage-impreza"] })[0];
const body = impreza.materialSlots.find((slot) => slot.role === "body");

gx.update("garage-impreza", {
  modelMaterialOverrides: {
    [body.id]: {
      color: "#d6e6ff",
      roughness: 0.24,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14
    }
  }
});

// Restore one recovered assignment, leaving every sibling override intact.
gx.update("garage-impreza", {
  modelMaterialOverrides: { [body.id]: null }
});

// Restore every assignment on this model.
gx.update("garage-impreza", { modelMaterialOverrides: null });
```

Overrides are sparse and merge at both levels: changing one property preserves the other
properties on that slot and preserves every sibling slot. Empty override maps are omitted
from exported documents. Supported properties are `color`, `opacity`, `emissive`, and
`emissiveIntensity` where the material exposes them; Standard adds `roughness` and
`metalness`; Physical adds `clearcoat` and `clearcoatRoughness`. Unsupported upgrades are
rejected rather than silently converting recovered material classes. The source texture,
UVs, color space, and source material remain owned by the model payload. The capability is
advertised as `model.material-slots`; the existing generic `update`, `query`, `state`,
`export`, and `load` tools provide bridge parity without renderer objects crossing the API.

Physics modes are `static`, `dynamic`, `kinematic`, and `trigger`. The default
`physics.collider: "auto"` preserves the predictable primitive collider inferred from the entity
type; for a model, that is the agent-supplied `geometry.width/height/depth` box. A model may instead
request its fitted asset geometry with `collider: "trimesh"` or `"convex-hull"`. Trimeshes are
static-only; use a convex hull for dynamic, kinematic, or trigger models. The scene document names
the policy and asset—not duplicate raw vertices—and the collider is created as soon as geometry JSON
is validated, without waiting for presentation textures.

`query()`/`state()` report `physics.collider` with `requested`, `effective`, `shapeCount`,
`vertexCount`, and `triangleCount`; `effective: "pending"` means an exact model collider is waiting
for geometry, while `effective: "error"` carries a terminal validation/load message. Exact intent
survives export/reload. Model fit/recenter, handedness, and entity scale are applied to the collision
mesh exactly as they are to the visual mesh. Payloads are
validated for finite positions and in-range triangle indices. Exact colliders are capped at 100,000
vertices and 100,000 triangles, and convex hulls at 8,192 input vertices.

Materials are `default`, `wall`, `finish`, `ground`, `ball`, and `human`; friction and restitution
can be overridden per entity. Set world gravity with `environment.physics.gravity`. Physics is real
rigid-body simulation, and `query()`/`state()` report current velocity and sleep state. Physics
entities stay at the world root so their transform has one unambiguous coordinate space. The editor
shows the model collider policy in its Physics section and forces `static` when `trimesh` is chosen.

### Serializable joints

Top-level `joints` connect two physics entities by stable ID. At least one body must be dynamic;
trigger bodies and unresolved entities are rejected. Anchors are local to each body. Revolute and
prismatic axes are expressed in body A's local space. A prismatic joint permits translation on that
axis and keeps contact between the joined bodies. Rope length is the maximum anchor separation.

```js
gx.addJoint({
  id: "hinge",
  type: "revolute",
  bodyA: "hinge-anchor",
  bodyB: "door",
  anchorA: [0, -1, 0],
  anchorB: [0, 1, 0],
  axis: [1, 0, 0]
});

gx.updateJoint("hinge", { axis: [0, 0, 1] });
gx.removeJoint("hinge");
```

Fixed joints may optionally set `frameRotationDegreesA` and `frameRotationDegreesB`. Rope joints
set a positive `length`. `state()` and `render_game_to_text()` report normalized joint definitions
plus `active`; `export()` retains the definitions without renderer or Rapier handles. Entity
transform rebuilds reconnect their joints, removing an entity removes its connected joints, and
removing physics from a connected entity is rejected. Joint mutations participate in
revision checks, transactions, undo, the async bridge, and document export/reload.

An entity with `type: "agent"` is a visible participant with a serializable role, status, perception radius, and semantic capability list. This describes who or what is present in a shared spatial explanation; it does not run arbitrary scripts or create a second AI runtime.

An agent's body is `geometry.height` tall and `geometry.radius` wide, and its avatar is drawn to fill that body. `agent.origin` says where the entity's position sits on the body: `"feet"` (the default) or `"center"`. A host that moves its agents as centred capsules, like the world service's islands, sets `"center"` so the avatar still stands on the ground. Only `"center"` is kept in an exported document.

```js
gx.spawn({ id: "eko", type: "agent", transform: { position: [0, 2.5, 0] },
  geometry: { height: 5, radius: 1 }, agent: { origin: "center" } });
```

Splines are visible, queryable entities. A `follow-spline` behavior references one by stable ID; entities driven by both a path and physics use `kinematic` mode—the modern equivalent of the archived mesh-controlled flag. `gx.update(id, { path: { points, closed, tension } })` replaces an existing spline's control points and visible line while preserving its ID and followers. Export/load and native undo/redo retain the updated path.

```js
gx.transaction([
  { op: "spawn", entity: {
    id: "flight-path",
    type: "spline",
    path: {
      points: [[-6, 2, 4], [-3, 4, -4], [3, 3, -5], [6, 2, 4]],
      closed: true,
      tension: 0.5
    },
    material: { color: "#55e9ff" }
  } },
  { op: "spawn", entity: {
    id: "path-sword",
    type: "model",
    asset: { id: "zoksword", fitSize: 2 },
    geometry: { width: 2, height: 0.4, depth: 0.6 },
    physics: { mode: "kinematic", material: "wall" },
    behaviors: [{
      type: "follow-spline",
      splineId: "flight-path",
      speed: 3,
      loop: true,
      orientToPath: true
    }]
  } }
]);

gx.pause(true);
gx.step(1); // deterministic spline and rigid-body advance
```

### Play Signal Trail

Signal Trail is a tiny experience built only from normal v2 entities, tags, prefabs, and interactions. Three beacon lenses begin dormant; awaken all three to stabilize the portal. Humans click them in 3D while agents discover and operate the same controls semantically.

```js
gx.loadStarter("signal-trail");

const signals = gx.query({ tag: "signal-node" });
signals.forEach((signal) => gx.interact(signal.id));

const powered = gx.query({ tag: "signal-energy" })
  .filter((entity) => entity.visible);
```

The Studio derives its `0 / 3` through `3 / 3` objective display from those ordinary visibility states; there is no hidden quest state or special script.

## Manage many playable levels

`gx.levels` exposes the BallZ map editor as a named, revisioned level library. ASCII is a compact import/export adapter; the canonical `graphysx.agent-level/v1` document keeps semantic tiles, dimensions, cell size, and revision independently of any one text encoding.

The library includes **The Funny Zigzagger** as a complete editable example. It uses ordinary `fire` and `ice` tiles: fire repels and launches the player, while ice attracts the player and preserves ground momentum. Both the vocabulary and its meaning are discoverable at runtime.

```js
gx.levels.tiles;
// ["floor", "wall", "start", "ring", "half", "finish", "hazard", "fire", "ice"]

gx.levels.tileSemantics.fire;
// "Repulsive force that launches upward"

gx.levels.open("funny-zigzagger"); // inspect or paint it in the shared editor
gx.levels.play("funny-zigzagger"); // play the exact same level document
```

```js
gx.levels.create({
  id: "moon-base",
  label: "Moon Base",
  width: 24,
  height: 18,
  cellSize: 2.8
});

gx.levels.transaction("moon-base", [
  { op: "fill", rect: { x: 0, y: 0, width: 24, height: 1 }, tile: "wall" },
  { op: "patch", changes: [
    { x: 12, y: 16, tile: "start" },
    { x: 12, y: 2, tile: "half" },
    { x: 12, y: 17, tile: "finish" },
    { x: 7, y: 9, tile: "ring" }
  ] }
]);

gx.levels.open("moon-base"); // the human editor shows the same revision
gx.levels.play("moon-base"); // compile through the existing playable race path
```

Large edits do not require retransmitting a whole map. An agent can observe and modify only the relevant region, with an optional optimistic revision guard:

```js
const area = gx.levels.region("moon-base", { x: 8, y: 6, width: 8, height: 6 });

gx.levels.patch("moon-base", [
  { x: 10, y: 8, tile: "hazard" },
  { x: 11, y: 8, tile: "ring" },
  { x: 12, y: 8, tile: "fire" },
  { x: 13, y: 8, tile: "ice" }
], { expectedRevision: area.revision });
```

Use `list()`, `get(id)`, `create()`, `remove()`, `open()`, `region()`, `patch()`, `fill()`, `resize()`, `transaction()`, `undo()`, `importAscii()`, `exportAscii()`, and `play()`. The current browser editor accepts up to 64 named levels and 4,096 cells per level (maximum 64 on either axis). Transactions are atomic, and `start`, `half`, and `finish` remain single-instance semantic tiles. ASCII exports use `^` for fire and `~` for ice; `render_game_to_text()` reports the active `forceZone` and `forceZonesTotal` during play.

```js
const portable = gx.levels.exportAscii("moon-base").value;

gx.levels.importAscii({
  id: "tiny-trial",
  rows: [
    "#######",
    "#..H..#",
    "#.o!..#",
    "#..S..#",
    "###F###"
  ]
});
```

## Simple interactions

Entities can expose a labeled `toggle-visibility`, `apply-impulse` or `play-sound` interaction. A person clicking the 3D object, its accessible Studio control, and an agent calling `interact()` all use the same atomic runtime path. Impulse targets must be dynamic rigid bodies, and receipts expose their resulting velocity.

`play-sound` fires a sound from scene data — `{ type: "play-sound", sound, volume?, positional?, refDistance?, targetIds? }`, where `sound` is a sound id (`sounds()`, curated or imported) or a URL. It is the one type where **`targetIds` may be omitted**: the common case is a pickup or gate sounding at its own position, and empty means "at the entity carrying the interaction" rather than "nowhere". Naming targets plays one overlapping one-shot at each. Put one on a trigger volume and a ring chimes when something crosses it, with no play-layer code in the loop:

## Steering (`steer()`)

A dynamic entity can carry a `steering` block — the two-body player model rebuilt from the original BallZ: a fire-arrow aim heading plus continuous thrust integrated inside the deterministic simulation step. `steer(id, { headingDegrees?, thrust?, turn?, kick? })` sets the absolute aim, the live inputs (-1..1; `turn` rotates the heading at `turnRateDegrees`/s, `thrust` applies `force` newtons along it), and/or fires a one-shot `kick` (0..1 of `kickImpulse`) along the heading — the golf-style launch. The speed limit is enforced per direction, so negative thrust always brakes and a turned heading always steers, even at the cap. `steering.arrowId` names an ordinary entity the runtime anchors at the subject and yaws to the heading, so what an agent aims is literally what a human sees. Read the live pose and tuning back from `query()`/`state()` (`entity.steering`); the document serialises pose and tuning but never the transient inputs. A human's arrow keys and mouse go through this same call — `pause(true)` + `step(dt)` + `steer()` is a complete, deterministic way for an agent to play BallZ.

### Opt-in rolling torque and waypoint steering

`steering.driveMode: "torque"` changes continuous thrust to a pure torque couple
`(direction.z,0,-direction.x) * force` in Nm. It produces no linear impulse in free
space; contact with the floor rolls the body. `angularSpeedCap` defaults to25rad/s
and limits torque-driven spin before and after each solver step. Existing force
steering remains the default with its previous integration and export shape.

`steering.waypoints: {pathId, markerId?, index?, reachRadius?, cooldownSeconds?, cruiseSpeed?}`
opts into a scene-native pilot using an ordinary spline's transformed control points.
It loops closed paths and stops at the last point of open paths; a missing path
halts automatic thrust. The cursor `index` (0..511) is saved and reset to zero by
`rules.reset()`. Arrival radius defaults to1 (range0.001..100); cooldown defaults
to0 (range0..60s). An optional non-dynamic marker follows the active target, including
through parent transforms. Path and marker references obey the existing namespace
and transient protections. Vehicle steering cannot combine with torque or waypoints.
Optional `cruiseSpeed` (0.1..10000m/s) adds velocity feedback toward that desired
speed, braking lateral momentum through ordinary steering. Omit it for the source
constant-thrust pursuit. Clear the pilot with `waypoints: null` to restore manual control.

Physics accepts optional `linearDamping` and `angularDamping` (0..100), with defaults of 0.08
for dynamic bodies. `gravityScale` (0..10, default 1) multiplies scene gravity on one body.
These opt-in fields, the path and
controller survive ordinary scene export/storage; live thrust/turn never do.

### Continuous controls (`steerLive()` and `setSlowdownLive()`)

The public API and agent bridge also expose non-transactional live controls:

- `steerLive(id, { headingDegrees?, thrust?, turn? })` accepts only finite numeric
  fields from this set. Heading is normalized; thrust/turn are clamped to -1..1.
  Extra fields, including `kick`, `jump` and configuration, are rejected atomically.
  Use the existing transactional `steer()` for impulses and authored changes.
- `setSlowdownLive(id, speedFactor)` accepts a finite factor from 0.75 through 1
  on a dynamic steerable body. A factor of 1 clears the effect without adding
  momentum. The physics step owns the damping; vertical velocity and spin are not
  damped by this effect. Loading a world or resetting the race clears it.

Both reject reserved live namespaces and host-owned transient entities. They do
not advance revision, append history/events, clear redo, or rebuild the body.
They can set inputs while paused: absolute aim updates immediately, while thrust,
turn and damping wait for simulation updates or explicit `step()` calls. Live
heading/pose may appear in an export; no new authored transaction is created.
The bridge lists both as mutations, so the external relay requires `edit` and the
current expected revision, even though the live input itself leaves that revision
unchanged. Positional arguments and success/failure receipts are identical to the
native API; a successful transport response can contain a rejected native receipt.


```js
gx.spawn({
  id: "ring-3", type: "torus", physics: { mode: "trigger" },
  interactions: [{ id: "chime", type: "play-sound", sound: "coin" }]
});
```

The runtime does not play audio — it validates the request and emits an `interaction.sound` event that the host's audio layer turns into a one-shot, the same entity-for-identity / host-pass-for-effect split `sound` entities use. Consequences worth knowing: playback needs the visitor's first click (browser autoplay policy), an unresolvable source is silent rather than an error, and the source is resolved at **play** time, so a document may reference an imported sound before `media.refresh()` has run.

```js
gx.loadStarter("glow-garden");

gx.interact("garden-heart:core", "toggle-power");
```

The receipt lists every target and its resulting visibility. Interactions also work as `{ op: "interact", id, interactionId? }` commands inside transactions or revision-guarded commits.

```js
{
  id: "power-button",
  type: "icosahedron",
  interactions: [{
    id: "toggle-lights",
    label: "Toggle room lights",
    type: "toggle-visibility",
    targetIds: ["light-left", "light-right"]
  }]
}
```

```js
gx.spawn({
  id: "launch-pad",
  type: "box",
  interactions: [{
    id: "launch-ball",
    label: "Launch the test ball",
    type: "apply-impulse",
    targetIds: ["ball"],
    impulse: [7, 5, 0]
  }]
});

gx.interact("launch-pad", "launch-ball");
gx.query({ ids: ["ball"] })[0].physics.linearVelocity;
```

## First world

```js
const gx = window.__GRAPHYSX__;

gx.create({
  schema: "graphysx.agent-world/v2",
  id: "ai-garden",
  label: "AI Garden",
  environment: {
    background: "#061521",
    ground: { visible: true, size: 32, color: "#102b2d", grid: true, gridColor: "#4bd6c8" }
  },
  entities: []
});

gx.transaction([
  { op: "spawn", entity: {
    id: "ambient", type: "ambient-light", intensity: 0.8,
    material: { color: "#9ed8ff" }
  } },
  { op: "spawn", entity: {
    id: "sun", type: "directional-light", intensity: 3,
    transform: { position: [8, 14, 6] },
    material: { color: "#fff1cf" }
  } },
  { op: "spawn", entity: {
    id: "seed", label: "Living Seed", type: "icosahedron",
    transform: { position: [0, 2.5, 0], scale: [1.4, 1.4, 1.4] },
    material: { color: "#7dffc4", emissive: "#176b4b", emissiveIntensity: 1.2 },
    tags: ["living", "focus"],
    behaviors: [
      { id: "seed-spin", type: "spin", axis: "y", speedDegrees: 24 },
      { id: "seed-pulse", type: "pulse", minimumScale: 0.9, maximumScale: 1.12, frequencyHz: 0.4 }
    ]
  } }
]);

gx.observe({ tag: "living" });
```

## Easy prefab composition

`prefabs()` returns the five built-in recipe descriptors and their exact expansion counts. `spawnPrefab()` is convenient for one placement; `spawn-prefab` is also a transaction command, so a whole composition remains atomic.

```js
gx.prefabs();

gx.spawnPrefab("luminous-tree", {
  position: [-4, 0, 2],
  palette: { primary: "#5de7ae", accent: "#ffd486" },
  tags: ["garden", "meeting-place"]
});
```

Available prefabs: `luminous-tree`, `signal-beacon`, `portal-arch`, `orbital-sculpture`, and `habitat-pod`. Each expands to ordinary stable-ID v2 entities; agents can query, update, reparent, animate, or remove every generated part afterward.

## Terrain and water

`terrain` is heightmap-backed ground that **carries its own static collider**, so objects land on it. It takes no `physics` field — the collider is implied by the entity, and a Rapier heightfield is built from the same height array as the mesh, so what you see and what you land on cannot drift apart.

```js
gx.spawn({
  id: "ground",
  type: "terrain",
  terrain: {
    heightmap: "highlands",   // gx.heightmaps() lists these with archive provenance
    size: 150,
    segments: 96,             // mesh and collider resolution; capped at 160
    heightScale: 11,
    heightOffset: -7,
    flattenRadius: 16,        // level pad at the local origin for placing built content
    flattenFalloff: 16,
    flattenHeight: 0
  }
});
```

Pass `heights` instead of `heightmap` to supply an inline field — any array of 0..1 values whose length is a perfect square. `state()` reports the resolved configuration plus the achieved `minimumHeight`/`maximumHeight` and `colliderVertices`, so an agent can answer "where is the ground here?" without raycasting.

`water` is a reflecting surface, with deliberately no collider — you look at it and fall through it.

```js
gx.spawn({
  id: "lake",
  type: "water",
  transform: { position: [0, -0.45, 0] },
  water: { size: 150, reflection: true, reflectionResolution: 256, rippleScale: 9 }
});
```

`reflection` re-renders the scene from the mirrored camera every frame it is visible — a real second scene pass. It is an opt-out flag rather than a host setting precisely so the cost is a scene-authoring decision: `gx.update("lake", { water: { reflection: false } })` swaps in a single lit plane with the same ripple normals. `reflectionResolution` defaults to 256 and is capped at 1024.

The Garage Impreza document uses `water.profile: "tv3d-selector"` for the historic DDS and
paired reflection and refraction views. In this profile, `size` supports up to 4096 units,
`rippleScale` sets the repeats across the plane, and `flowSpeed` scrolls both axes in
tiles per second. The profile persists through scene export and reload. Setting
`profile: null` selects the ordinary water shader.

## Flocks and force fields

`flock` is a self-steering population — Reynolds separation/alignment/cohesion in one instanced draw call, capped at 240 members, with `sphere` or `box` bounds. `gx.flocks()` lists the presets; `state()` reports live `memberCount` / `leadPosition` / `averageSpeed` so a stalled flock is visible without watching it.

`force-field` is the one entity that acts on *other* entities rather than itself. `gx.forceFields()` lists five presets across four kinds — `attractor` (inverse-square gravity, mass-independent), `flow` (a smooth animated vector field), `drag` (speed² resistance inside a volume), and `vortex` (tangential swirl).

```js
gx.spawn({ id: "well", type: "force-field", transform: { position: [0, 4, 0] },
  forceField: { kind: "attractor", strength: 50, radius: 14, affectsBodies: true, affectsFlocks: true } });
```

A field pushes dynamic rigid bodies, flock members, and (opt-in via `affectsParticles`) live particles inside its `sphere`/`box`/`infinite` region — `affectsTags` narrows it to tagged entities. It never takes a `physics` field of its own. `state().forceField` reports `affectedCount` and `peakAcceleration` from the last step, so a present-but-inert field (wrong radius, wrong tags) is distinguishable from a working one.

## Rules: what a crossing means

A `trigger` volume reports that something entered it and deliberately says nothing about what
that meant. The `rules` block on the scene document says: a spawn point, ordered checkpoints,
laps, an elapsed clock, and a finish condition.

It lives **in** the document — `graphysx.agent-world/v2` gained one optional top-level key, not
a sibling schema. So a course's win condition travels through `export()`, `save()`, the scene
store and its SSE broadcast on exactly the same path as its geometry, and an agent edits it
with an ordinary write instead of a second protocol.

```js
gx.create({
  schema: "graphysx.agent-world/v2",
  id: "course", label: "Course",
  entities: [ /* … gates as physics.mode: "trigger" … */ ],
  rules: {
    schema: "graphysx.agent-rules/v1",
    subjectId: "ball",                                  // whose crossings count
    spawn: { entityId: "ball", position: [0, 1, 0] },
    checkpoints: [{ triggerId: "cp-1" }, { triggerId: "cp-2" }],  // ordered
    collectibles: { tag: "pickup", requiredToFinish: true },      // order-free
    finish: { triggerId: "finish" },
    laps: 2,
  },
});

gx.rules.status();   // → the live run
gx.rules.get();      // → the block (scene data)
gx.rules.set(block); // → install/replace; validates every id, arms a fresh run
gx.rules.reset();    // → re-arm and put the subject back on its spawn
```

Crossings only count in order: gate 2 before gate 1 is a no-op, and the finish banks a lap only
once the lap's gates and required pickups are in. Cutting the course simply never completes it.
A run's clock is **simulation** time, so `pause()` freezes it and `step()` advances it exactly
as much as it stepped; a finished run's time stops rather than drifting upward.

`status()` returns:

| Field | Meaning |
| --- | --- |
| `phase` | `idle` · `running` · `complete` · `expired` |
| `lap` / `laps` | Laps banked, laps required. |
| `checkpointIndex` / `checkpointCount`, `nextCheckpointId` | Progress through this lap's ordered gates. |
| `collected` / `collectibleIds` / `collectibleCount` | Pickups taken, and the set resolved at arm time. |
| `elapsedSeconds`, `outcome` | Simulation-time clock; `complete` or `timeout`. |
| `sequence` | The event cursor the run is holding. |
| `desynced`, `resyncs` | Whether the run's evidence had a gap in it. See below. |

### `dropped` is honoured, and what that costs

The evaluator polls `events(since)` rather than subscribing, so it can miss events — and
`api.events()` reports exactly that with `dropped: true` when the requested sequence has aged
out of the 512-entry ring. This is not hypothetical: `step(30)` runs 1800 substeps in one call
and a busy course can overflow the buffer inside it.

What a gap costs is asymmetric, and the run treats it that way:

- **Pickups are recovered.** A collected item hides itself through its own `toggle-visibility`
  interaction, so "which are gone" is a fact about the *world*. The set is rebuilt from the
  scene, exactly.
- **Laps and gate progress are not.** Nothing in world state records that you crossed gate 3.
  They are kept as-is — a gap can only ever *under*-count them — and the run is marked
  `desynced` permanently, with a `resyncs` tally.

A desynced run is still a run; its **time is not a time to put on a leaderboard**, and both the
status object and the BallZ completion panel say so rather than leaving the caller to guess.
The flag is sticky: later clean pages do not launder it back to trustworthy.

Reading the run is also strictly better than reading the stream yourself. `status()` is
advanced inside the simulation tick, so a slow consumer polling it gets a late repaint, never a
lost lap.

## Collaboration commits

Use `commit()` when multiple agents may edit the same world. `expectedRevision` is an optimistic concurrency guard: a stale observation is rejected without changing entities, revision, or accepted commit history.

```js
const observedRevision = gx.state().revision;

gx.commit({
  actor: { id: "garden-agent", label: "Garden Agent", kind: "agent" },
  intent: "Create a luminous gathering place",
  expectedRevision: observedRevision,
  commands: [
    { op: "spawn-prefab", prefabId: "luminous-tree", options: { position: [-4, 0, 2] } },
    { op: "spawn-prefab", prefabId: "portal-arch", options: { position: [4, 0, 2] } }
  ]
});

gx.history(observedRevision);
```

Accepted commit summaries record commit ID, world ID, actor, intent, revision, command count, and simulation time. `state().recentCommits` and actor-attributed conflict events make the same collaboration history visible to people and agents.

## Public surface

| Method | Purpose |
| --- | --- |
| `open()`, `demo()` | Open the studio or restore the built-in API-created demonstration. |
| `assets()` | Discover recovered complex models that can be spawned by stable asset ID. |
| `textures()` | Discover stable semantic textures, previews, descriptions, and repeat defaults. |
| `media.*` | Runtime imports from the local asset store: `status()`, `list(kind?)`, async `refresh()`, `browse(path?)`, `import(path, options?)`, `importSky(folder, options?)`, `register(options)`, `remove(id)`, `terrainHeights(id, samples?)`. |
| `skies()`, `emitters()` | Discover the per-scene skybox sets (curated archive sets plus any imported through `media.importSky`) and the archive particle-emitter presets. |
| `sounds()` | Discover the archive sound samples plus media-library imports, for `sound` entities. |
| `heightmaps()` | Discover the curated terrain heightmaps, with archive provenance, for `terrain` entities. |
| `flocks()`, `forceFields()` | Discover the Nature-of-Code simulation presets: self-steering boid flocks and force fields (attractor/flow/drag/vortex). |
| `crowds()` | Discover the crowd presets adapted from the race scene's NPC population. |
| `formulas()`, `dna()` | Discover the recovered Math Game formula presets and Living Forest genome presets. |
| `importLegacyXml(xml, options?)` | Migrate archived GraphysX `Object3D` XML into a validated v2 world with warnings. |
| `create(definition)`, `clear(id?, label?)` | Replace the current world from a complete v2 definition. |
| `spawn(entity)`, `update(id, patch)`, `remove(id)` | Perform a single entity edit. |
| `attachBehavior(id, behavior)`, `detachBehavior(id, behaviorId)` | Change simulation behavior without replacing an entity. |
| `interact(id, interactionId?)` | Trigger the same atomic labeled action used by 3D clicks and accessible Studio controls. |
| `steer(id, input)` | Drive a steerable subject: absolute aim heading, live thrust/turn inputs, or a one-shot kick — the same call the BallZ keyboard and mouse make. |
| `steerLive(id, input)` | Continuous-only steering with finite heading/thrust/turn; no authored transaction, impulses or history. |
| `setSlowdownLive(id, speedFactor)` | Transient 0.75..1 horizontal slowdown for a dynamic steerable body; simulation-step owned and cleared with 1. |
| `rules.standings()` | Ranked per-racer runs of a multi-subject course (`rules.subjects`), or null for a solo course. Each racer gets its own laps/gates/clock from the same trigger stream; rings are shared (a taken ring hides for everyone). |
| `starters()`, `loadStarter(id, options?)` | Discover or load complete, lit, editable starter worlds in one call. |
| `prefabs()`, `spawnPrefab(id, options?)` | Discover or place reusable multi-entity 3D recipes. |
| `transaction(commands)` | Commit a multi-object edit atomically; any invalid command rolls the whole batch back. |
| `commit(changeSet)`, `history(sinceRevision?)` | Apply actor-aware revision-guarded edits and inspect accepted collaboration history. |
| `select(ids)` | Share stable entity selection with viewport picking, the outliner, inspector, and transform gizmo. |
| `query(filter)`, `observe(filter?)`, `state()` | Read entities or a complete serializable world state. |
| `events(since?)` | Read the typed, sequence-numbered event stream. Honour `dropped`: it means resync from `state()`. |
| `rules.get()`, `rules.set(block)` | Read or install the scene's rules block — spawn, ordered checkpoints, laps, timer, finish. |
| `rules.status()`, `rules.reset()` | Read the live run, or re-arm it and return the subject to its spawn. |
| `pause(boolean)`, `step(seconds)` | Control deterministic simulation time. |
| `undo()` | Restore the definition before the most recent successful edit. |
| `export()`, `exportDocument()`, `exportLegacyXml(optionalDefinition)`, `save(name)`, `load(nameOrDefinition)` | Move worlds between JSON, warning-first SceneNET v1.2 XML, memory, and local browser storage; `exportDocument()` drops session-only spawns and JSON remains lossless. |
| `levels.*` | Manage, region-edit, ASCII-import/export, open, and play a persistent library of semantic grid levels. |
| `schema`, `worldSchema`, `levelSchema`, `version`, `capabilities` | Constant contract identifiers and capability lists — value paths, readable through the bridge like any method. |

Every mutating method returns `{ ok, revision, value?, error? }`. Entity IDs are stable and revisions change only after a successful edit.

## Scene vocabulary

Entity types: `group`, `agent`, `box`, `sphere`, `icosahedron`, `cylinder`, `cone`, `torus`, `plane`, `spline`, `model`, `emitter`, `sound`, `terrain`, `water`, `flock`, `force-field`, `formula-field`, `ambient-light`, `directional-light`, and `point-light`.

A `formula-field` takes `formula: { preset }`, the recovered `kind: "parabola"` or `"slope"` with A/B/C/M/X coefficients, or `kind: "expression"` with any Math Lab formula in x, a, b, c and m (`{ expression: "a*sin(b*x) + c" }`, shared grammar `src/math-expression.ts`). A formula outside the grammar is refused; an expression molecule that is undefined or would leave the board is hidden, not pinned.

A `sound` entity is a placed audio source: `sound: { source, volume?, loop?, autoplay?, positional?, refDistance? }`, where `source` is a sound id (`sounds()`) or URL. The runtime keeps a selectable wireframe marker (`marker: false` hides it, like a point light's bulb) and the config in the document; the host plays it through the camera's audio listener — positionally attenuated by default, starting after the visitor's first click (browser autoplay policy). A hidden sound entity is muted, no rigid body is accepted, and imports from the media library are usable the moment `media.refresh()` lands.

```js
gx.spawn({ id: "ambience", type: "sound", transform: { position: [0, 2, 0] },
  sound: { source: "coin", volume: 0.5, refDistance: 12 } });
```

The environment block carries `background`, `sky` (per-scene skybox), `lighting`, `post`, `overlay` (generative 2D layer), `envelope`, `ground`, and `physics.gravity`. `lighting` is `null` for the compatibility look (selected sky lights the scene, otherwise the neutral studio), or `{ source: "sky" | "studio", intensity, yawDegrees, backgroundIntensity, backgroundBlur }`; the numeric ranges are 0–3, -180–180, 0–3, and 0–1. Source changes affect reflections without removing the visible sky, and explicit `sky` safely uses Studio until a sky is available. `envelope` is the scene's viewing envelope — `{ fogNear, fogFar, cameraFar }` in world units, or `null` (the default) for the host values: fog 34–130 and camera far 260, tuned to showroom-sized scenes. A world larger than a few dozen units should declare one; the recovered archive worlds span 56–1135 units, and without an envelope the host's fog wall and far plane swallow them.

Point lights draw a small emissive marker sphere at their origin so an invisible thing can be found and selected. `marker: false` on the entity — at spawn or via `update` — removes the lightbulb and keeps the light, which is what a composed scene lighting a showpiece wants.

Behaviors: `spin`, `bob`, `orbit`, `pulse`, `look-at`, and `follow-spline`. Interaction types: `toggle-visibility`, `apply-impulse` and `play-sound`. Dynamic entities can additionally carry a `steering` block driven by `steer()` (see **Steering**).

Queries can filter by `ids`, `type`, `tag`, case-insensitive `labelIncludes`, or a world-space `within: { center, radius }` test. Transactions and collaborative commits accept `spawn`, `spawn-prefab`, `update`, `remove`, `attach-behavior`, `detach-behavior`, `interact`, `steer`, `set-environment`, and `select` commands.

The same vocabulary, machine-readable: every build writes `dist/embed/world-vocabulary.json` (operations, entity types, fields with the bounds the validator enforces, curated ids, prefabs, behaviors, interactions, joints, reserved id namespaces, review limits and one example list per family), served at `/embed/world-vocabulary.json` and as the MCP resource `graphysx://world-vocabulary`. It is derived from `server/scene-commands.mjs` and the runtime catalogues, never retyped; `test/world-vocabulary.test.mjs` holds it to the TypeScript unions. AgentX Core builds its proposal prompt from it (`docs/NESTOR_PROPOSALS.md`).

The current contract intentionally stays above Three.js. Future renderers can implement the same world schema while agents keep using the same tools.
