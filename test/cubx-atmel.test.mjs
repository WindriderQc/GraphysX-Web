import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { productAssetManifest } from "../scripts/product-assets.mjs";
import { validateStoredSceneDefinition } from "../server/scene-commands.mjs";
const { atmelIdleCamera, ATMEL_IDLE_SECONDS, buildCubxAtmel, atmelSequence, atmelState, atmelStudioPose, atmelClock, updateAtmelClock, atmelPanelCommands, atmelAutomatic, ATMEL_INDICATOR_SLOT, ATMEL_MACHINE } = await importBrowserModule(new URL("../src/cubx-atmel-scene.ts", import.meta.url));
const { sampleKeyframeTrack } = await importBrowserModule(new URL("../src/agent-world-motion.ts", import.meta.url));
const { clockDigit, moveClockDigit, stepClockDigit, dialId } = await importBrowserModule(new URL("../src/cubx-clock-controls.ts", import.meta.url));
const data = JSON.parse(readFileSync(new URL("../public/assets/ports/archive-cubx-atmel.json", import.meta.url)));
const reflection = new Matrix4().makeScale(1, 1, -1);
function commandsOn(document, commands) {
  const copy = structuredClone(document);
  for (const command of commands) {
    const e = copy.entities.find(e => e.id === command.id);
    if (command.op === "update") Object.assign(e, command.patch);
    if (command.op === "detach-behavior") e.behaviors = e.behaviors?.filter(b => b.id !== command.behaviorId);
    if (command.op === "attach-behavior") (e.behaviors ??= []).push(command.behavior);
  }
  return copy;
}
function poses(document, elapsed) {
  const result = new Map();
  for (const e of document.entities) {
    const p = new Vector3(...(e.transform?.position ?? [0, 0, 0]));
    const q = new Quaternion().setFromEuler(new Euler(...(e.transform?.rotationDegrees ?? [0, 0, 0]).map(v => v * Math.PI / 180)));
    const options = { scale: new Vector3(...(e.transform?.scale ?? [1, 1, 1])), visible: e.visible ?? true };
    for (const behavior of e.behaviors ?? []) if (behavior.type === "keyframes") sampleKeyframeTrack(behavior, elapsed, p, q, options);
    const local = new Matrix4().compose(p, q, options.scale), parent = result.get(e.parentId);
    result.set(e.id, { matrix: parent ? parent.matrix.clone().multiply(local) : local, visible: options.visible && (parent?.visible ?? true) });
  }
  return result;
}
const matrixError = (a, b) => Math.max(...a.elements.map((v, i) => Math.abs(v - b.elements[i])));
function endpoints(actor, id, pose) {
  return actor.meshes.flatMap(mesh => {
    const min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity);
    for (let i = 0; i < mesh.positions.length; i += 3) { const v = new Vector3(mesh.positions[i], mesh.positions[i + 1], -mesh.positions[i + 2]); min.min(v); max.max(v); }
    return [min, max].map(v => v.applyMatrix4(pose.get(`atmel-${id}-n${mesh.nodeId}`).matrix));
  });
}

test("Atmel recovery ships independently pinned actors, native click meshes, source-origin models and terrain", async () => {
  const pins = JSON.parse(readFileSync(new URL("../src/content/cubx-atmel-sources.json", import.meta.url)));
  assert.deepEqual(data.sourcePins, pins.records); assert.equal(pins.records.length, 54);
  assert.equal(Object.keys(data.actors).length, 8); assert.equal(Object.keys(data.studies).length, 8); assert.equal(data.clicks.length, 8);
  for (const [id, actor] of Object.entries(data.actors)) {
    assert.equal(actor.meshes.length, 23); assert.equal(actor.ranges[0].end, 100);
    assert.equal(actor.sha256, pins.records.find(pin => pin.source === actor.source).sha256, id);
  }
  assert.equal(data.models.domotics.vertexCount, 14422); assert.equal(data.models.domotics.triangleCount, 28524);
  assert.equal(data.models.closed.vertexCount, 2264); assert.equal(data.models.closed.triangleCount, 2750);
  assert.equal(data.terrain.heights.length, 65 ** 2); assert.ok(data.terrain.heights.every(h => h >= 0 && h <= 1));
  const shipped = new Set((await productAssetManifest()).files);
  assert.ok(shipped.has("/assets/ports/archive-cubx-atmel.json"));
  for (const descriptor of Object.values(data.models)) {
    const model = JSON.parse(readFileSync(new URL("../public" + descriptor.url, import.meta.url)));
    assert.equal(model.bounds, undefined, "independent fitting must not destroy native origins");
    assert.equal(model.provenance.sourceSha256, descriptor.sourceSha256); assert.ok(shipped.has(descriptor.url));
    for (const mesh of model.meshes) for (const material of mesh.materials) if (material.textureUrl) assert.ok(shipped.has(material.textureUrl));
  }
});

test("every Atmel first key agrees with independent bind matrices, including passive cylinder quaternions", () => {
  const document = buildCubxAtmel(data), base = poses(document, 0);
  for (const [id, actor] of Object.entries(data.actors)) {
    const choice = id === "open" ? 1 : Number(id.slice(3));
    const posed = poses(commandsOn(document, atmelSequence(data, document, "open", choice, 0)), 0);
    for (const node of actor.nodes) {
      const expected = base.get(`atmel-rig-${id}`).matrix.clone().multiply(reflection).multiply(new Matrix4().fromArray(node.worldMatrix)).multiply(reflection);
      assert.ok(matrixError(expected, posed.get(`atmel-${id}-n${node.id}`).matrix) < 1e-5, `${id}/${node.name} must start on its source pivot`);
    }
  }
});

test("all seven Get actors keep 23 meshes rigid and bring their own native corner to the direct opening slot", () => {
  const document = buildCubxAtmel(data);
  for (let choice = 2; choice <= 8; choice++) {
    const id = "get" + choice, actor = data.actors[id], animated = commandsOn(document, atmelSequence(data, document, "open", choice, 0));
    const start = poses(animated, 0), points = endpoints(actor, id, start);
    for (let frame = 0; frame <= 100; frame += 5) {
      const current = endpoints(actor, id, poses(animated, frame / 30));
      for (let a = 0; a < points.length; a++) for (let b = 0; b < a; b++) assert.ok(Math.abs(current[a].distanceTo(current[b]) - points[a].distanceTo(points[b])) < 1e-5, `choice ${choice}, frame ${frame}: connectors cannot slide or flip`);
    }
    const group = actor.nodes.find(n => n.name === "Group01"), groupId = `atmel-${id}-n${group.id}`;
    const delta = poses(animated, 100 / 30).get(groupId).matrix.clone().multiply(start.get(groupId).matrix.clone().invert());
    const raw = data.clicks[choice - 1].bounds, nativeCorner = new Vector3(...raw.min.map((v, i) => Math.sign((v + raw.max[i]) / 2) * 25 * (i === 2 ? -1 : 1)));
    const root = start.get(ATMEL_MACHINE).matrix;
    const arrived = nativeCorner.applyMatrix4(root).applyMatrix4(delta), openingSlot = new Vector3(25, 25, 25).applyMatrix4(root);
    assert.ok(arrived.distanceTo(openingSlot) < .003, `Get${choice} brings its own selection volume to the opening corner`);
  }
});

test("native petals open outward around fixed hinges while the rest of the Atmel actor stays still", () => {
  const document = buildCubxAtmel(data), animated = commandsOn(document, atmelSequence(data, document, "open", 1, 0)), start = poses(animated, 0);
  const actor = data.actors.open, petals = actor.nodes.filter(n => ["Left", "Top", "Right"].includes(n.name));
  assert.equal(petals.length, 3);
  const core = new Vector3(25, 25, 25).applyMatrix4(start.get(ATMEL_MACHINE).matrix);
  const moving = new Set(petals.flatMap(node => [node.id, ...actor.nodes.filter(n => n.parent === node.id).map(n => n.id)]));
  for (let frame = 0; frame <= 100; frame += 5) {
    const now = poses(animated, frame / 30);
    for (const node of actor.nodes.filter(n => !moving.has(n.id))) assert.ok(matrixError(start.get(`atmel-open-n${node.id}`).matrix, now.get(`atmel-open-n${node.id}`).matrix) < 1e-5, `${node.name} stays fixed during opening`);
    for (const node of petals) {
      const id = `atmel-open-n${node.id}`;
      assert.ok(new Vector3().setFromMatrixPosition(start.get(id).matrix).distanceTo(new Vector3().setFromMatrixPosition(now.get(id).matrix)) < 1e-5, `${node.name} keeps its hinge`);
      const mesh = actor.meshes.find(m => actor.nodes[m.nodeId].parent === node.id || m.nodeId === node.id);
      const centre = new Vector3(); for (let i = 0; i < mesh.positions.length; i += 3) centre.add(new Vector3(mesh.positions[i], mesh.positions[i + 1], -mesh.positions[i + 2])); centre.multiplyScalar(3 / mesh.positions.length);
      const before = centre.clone().applyMatrix4(start.get(`atmel-open-n${mesh.nodeId}`).matrix), after = centre.clone().applyMatrix4(now.get(`atmel-open-n${mesh.nodeId}`).matrix);
      const travel = after.sub(before).dot(before.clone().sub(core).normalize());
      assert.ok(travel >= -1e-5, `${node.name} opens away from the cube`); if (frame === 100) assert.ok(travel > .15);
    }
  }
});

test("eight complete cycles keep exactly one visible rig at switches, including large steps and the direct first choice", () => {
  const document = buildCubxAtmel(data);
  const visibleRigs = (doc, time) => [...poses(doc, time)].filter(([id, p]) => id.startsWith("atmel-rig-") && p.visible).map(([id]) => id);
  for (let choice = 1; choice <= 8; choice++) {
    const opened = commandsOn(document, atmelSequence(data, document, "open", choice, 12)), duration = choice === 1 ? 100 / 30 : 200 / 30;
    for (const time of [12, 12 + 100 / 30 - 1e-7, 12 + 100 / 30, 12 + duration, 300]) assert.equal(visibleRigs(opened, time).length, 1);
    assert.equal(atmelState(opened, 12 + duration).phase, "opened");
    const returned = commandsOn(opened, atmelSequence(data, opened, "return", choice, 50));
    for (const time of [50, 50 + 100 / 30, 50 + duration, 300]) assert.equal(visibleRigs(returned, time).length, 1);
    assert.equal(atmelState(returned, 50 + duration).phase, "idle"); assert.deepEqual(visibleRigs(returned, 300), ["atmel-rig-closed"]);
    const ending = poses(returned, 300), beginning = poses(document, 0);
    for (const node of data.actors.open.nodes) assert.ok(matrixError(ending.get(`atmel-open-n${node.id}`).matrix, beginning.get(`atmel-open-n${node.id}`).matrix) < 1e-5);
  }
});

test("waiting rotates the complete closed machine and aligns from its actual pose before selecting", () => {
  const document = buildCubxAtmel(data), waiting = commandsOn(document, atmelSequence(data, document, "saver", 1, 0));
  // TV3D65.dll, degree mode, probe-flightx-tv3d.exe atmel. Reflect the basis once.
  for (const [angle, x, y, z, w] of [
    [20, .1981076, .138716429, .138716429, .960348248],
    [45, .461939752, .1913417, .1913417, .844623148],
    [90, .70710665, -2.98023224e-8, -2.98023224e-8, .70710665],
    [120, .5915063, -.1584937, -.1584937, .7745191],
    [180, -4.37113847e-8, 4.37113847e-8, 4.37113847e-8, 1],
    [240, -.1584936, .591506362, .591506362, .524518847],
    [270, 0, .7071067, .7071067, 5.96046448e-8],
    [360, -8.74227837e-8, -8.74227837e-8, -8.74227837e-8, -1],
  ]) {
    const expected = new Quaternion(-x, -y, z, w).normalize();
    const actual = new Quaternion();
    poses(waiting, angle / 20).get(ATMEL_MACHINE).matrix.decompose(new Vector3(), actual, new Vector3());
    assert.ok(actual.angleTo(expected) < .0005, `rotation at ${angle}° per axis`);
  }
  const begin = poses(waiting, 0), later = poses(waiting, 1.7);
  const native = data.clicks.map(m => new Vector3(...m.bounds.min.map((v, i) => (v + m.bounds.max[i]) / 2 * (i === 2 ? -1 : 1))));
  const a = native.map(v => v.clone().applyMatrix4(begin.get(ATMEL_MACHINE).matrix)), b = native.map(v => v.clone().applyMatrix4(later.get(ATMEL_MACHINE).matrix));
  assert.ok(a[0].distanceTo(b[0]) > .2);
  for (let i = 0; i < 8; i++) for (let j = 0; j < i; j++) assert.ok(Math.abs(a[i].distanceTo(a[j]) - b[i].distanceTo(b[j])) < 1e-8);
  const q = new Quaternion(), p = new Vector3(), s = new Vector3(); later.get(ATMEL_MACHINE).matrix.decompose(p, q, s);
  const rotation = new Euler().setFromQuaternion(q).toArray().slice(0, 3).map(v => v * 180 / Math.PI);
  const aligned = commandsOn(waiting, atmelSequence(data, waiting, "open", 8, 1.7, rotation));
  assert.equal(atmelState(aligned, 1.7).phase, "aligning");
  assert.ok(matrixError(poses(aligned, 1.7).get(ATMEL_MACHINE).matrix, later.get(ATMEL_MACHINE).matrix) < 1e-8, "alignment must not snap to the default pose");
  assert.equal(atmelState(aligned, 1.7 + .45).phase, "rotating");
});

test("the Atmel welcome carries its two source skies and water into Studio at the current time", () => {
  const scene = buildCubxAtmel(data);
  const sky = scene.environment.dayNight;
  assert.deepEqual([sky.cycleSeconds, sky.phaseOffset, sky.day.sky, sky.night.sky], [43.2, 0, "lostvalley", "clearnight"]);
  const water = scene.entities.find(entity => entity.id === "atmel-water");
  assert.equal(water.parentId, "atmel-main");
  assert.deepEqual(water.transform.position, [0, 85 * .03, 0]);
  assert.deepEqual([water.water.profile, water.water.size, water.water.rippleScale, water.water.flowSpeed], ["tv3d-selector", 4096 * .03, 16, .5]);
  const pose = atmelStudioPose(scene, 54);
  assert.equal(pose.environment.dayNight.phaseOffset, .25);
  assert.equal(sky.phaseOffset, 0);
  assert.deepEqual(pose.entities.find(entity => entity.id === water.id), water);
});

test("the Atmel welcome keeps all fifty plates and the three compiled emitters at source scale", () => {
  const scene = buildCubxAtmel(data);
  const ids = new Set(["atmel-main", "atmel-sun", "atmel-notes", "atmel-explosion"]);
  validateStoredSceneDefinition({ ...scene, entities: scene.entities.filter(entity => ids.has(entity.id) || ids.has(entity.parentId) && entity.type !== "model" && entity.id !== ATMEL_MACHINE) });
  const world = poses(scene, 0);
  const origin = id => new Vector3().setFromMatrixPosition(world.get(id).matrix);
  assert.ok(origin("note-add-0").distanceTo(new Vector3(0, -7.5, 0)) < 1e-8);
  assert.ok(origin("note-plate-49").distanceTo(new Vector3(9, 1.5, -5.4)) < 1e-8);
  assert.equal(scene.entities.filter(entity => entity.tags?.includes("note-plate")).length, 50);
  assert.equal(scene.entities.filter(entity => entity.tags?.includes("note-add") && entity.visible).length, 1);
  const effects = scene.entities.filter(entity => entity.tags?.includes("atmel-system-effect"));
  assert.deepEqual(effects.map(entity => entity.emitter.preset), [0, 1, 2].map(id => "tv3d-compiled-explosion1-" + id));
  for (const emitter of effects) {
    assert.equal(emitter.emitter.enabled, false);
    assert.ok(origin(emitter.id).distanceTo(origin("atmel-sun")) < 1e-8);
  }
});

test("the Atmel idle camera uses the six source delays and follows the machine pivot", () => {
  assert.deepEqual(ATMEL_IDLE_SECONDS,[1,2,5,10,15,30]);
  const center = [-12,15,0];
  const {traces} = JSON.parse(readFileSync(new URL("./fixtures/revival/tv3d-camera.json", import.meta.url)));
  assert.equal(atmelIdleCamera(0,100,center),null);
  for (const delay of ATMEL_IDLE_SECONDS) {
    assert.equal(atmelIdleCamera(delay,delay,center),null);
    for (const trace of traces.filter(t => t.mode === "cubx-camera")) {
      for (const [frame, angle, x, y, z] of trace.poses) {
        assert.equal(angle,5);
        const camera = atmelIdleCamera(delay,delay+frame*trace.delayMs/1000,center);
        assert.deepEqual(camera.target,center);
        assert.ok(new Vector3(...camera.position).distanceTo(new Vector3(x,y,-z).multiplyScalar(.03))<1e-5);
      }
    }
    const tour = atmelIdleCamera(delay,delay+18,center,true);
    assert.ok(new Vector3(...tour.position).distanceTo(new Vector3(...atmelIdleCamera(delay,delay+1,center).position))>40);
    assert.deepEqual(tour.target,center);
  }
});

test("the four 3D schedules retain the original controls, cursor stops and digit positions", async () => {
  const scene = buildCubxAtmel(data);
  const shipped = new Set((await productAssetManifest()).files);
  const pins = JSON.parse(readFileSync(new URL("../src/content/cubx-atmel-sources.json", import.meta.url)));
  for (const [key, vertices, triangles, groups] of [["arrow", 18, 8, 1], ["plus", 72, 44, 1], ["selector", 48, 32, 1], ["accept", 797, 820, 2]]) {
    const url = "/assets/ports/archive-cubx-clock-" + key + ".json";
    const model = JSON.parse(readFileSync(new URL("../public" + url, import.meta.url)));
    assert.ok(shipped.has(url));
    assert.equal(model.provenance.sourceSha256, [...pins.records, ...pins.clockControls].find(pin => pin.source === model.provenance.archiveSource).sha256);
    const mesh = model.meshes[0];
    assert.deepEqual([mesh.positions.length / 3, mesh.indices.length / 3, mesh.groups.length], [vertices, triangles, groups]);
    if (key === "arrow") assert.equal(mesh.normals, undefined, "Zero normals must use the loader's face reconstruction");
    for (const material of mesh.materials) if (material.textureUrl) assert.ok(shipped.has(material.textureUrl));
    if (key === "accept") assert.deepEqual(mesh.materials.map(m => m.name), ["ClosedIcon.bmp", "gold_01.jpg"]);
  }
  for (const clock of ["light-on", "light-off", "fan-on", "fan-off"]) {
    const id = dialId(clock);
    const get = key => scene.entities.find(e => e.id === id + key);
    assert.equal(get("").visible, false);
    assert.equal(get("-select").visible, false);
    assert.deepEqual(get("-minus").geometry, { width: 80 * .03, height: 15 * .03, depth: 10 * .03 });
    assert.equal(get("-right").transform.rotationDegrees[2], 270);
    assert.deepEqual(get("-plus").transform.position, [10.5, 2.25, 0]);
    assert.deepEqual(get("-accept").transform.position, [15, .75, 0]);
    assert.deepEqual(moveClockDigit(scene, clock, -1, .03), []);
    let current = scene;
    for (const [i, offset] of [55, 165, 220].entries()) {
      current = commandsOn(current, moveClockDigit(current, clock, 1, .03));
      assert.equal(clockDigit(current, clock), i + 1);
      assert.deepEqual(current.entities.find(e => e.id === id + "-cursor").transform.position, [offset * .03, .75, 0]);
    }
    assert.deepEqual(moveClockDigit(current, clock, 1, .03), []);
  }
  assert.equal(stepClockDigit("23:59", 3, 1), "23:50");
  assert.equal(stepClockDigit("00:00", 2, -1), "00:50");
  assert.equal(stepClockDigit("23:59", 1, 1), "20:59");
  assert.equal(stepClockDigit("19:59", 0, 1), "09:59");
});

test("panel schedules cross midnight, switch at minute boundaries and keep manual overrides", () => {
  let doc = buildCubxAtmel(data, "21:59");
  const edit = change => { doc = commandsOn(doc, atmelPanelCommands(data, doc, change)); };
  const on = name => doc.entities.find(e => e.id === "atmel-"+name+"-indicator").modelMaterialOverrides[ATMEL_INDICATOR_SLOT].color === "#63d3a2";
  edit({ clock: "fan-on", value: "22:00" });
  edit({ clock: "fan-off", value: "06:00" });
  edit({ automatic: true });
  assert.equal(on("fan"), false);
  for(const [value,active] of [["22:00",true],["00:00",true],["05:59",true],["06:00",false],["11:11",false]]) {
    edit({ clock: "main", value });
    assert.equal(on("fan"), active);
    assert.equal(on("light"), false);
  }
  edit({ clock: "light-off", value: "15:00" });
  assert.equal(on("light"), true);
  edit({ toggle: "fan" });
  assert.equal(atmelAutomatic(doc),false);
  edit({ clock: "main", value: "16:00" });
  assert.equal(on("fan"),true);
  assert.equal(on("light"),true);
  assert.deepEqual(atmelPanelCommands(data,{...doc,id:"foreign"},{automatic:true}),[]);
});

test("clock edits preserve glyph transforms, materials, children and foreign tags, while rejecting invalid hours", () => {
  const document = buildCubxAtmel(data, "23:59"), digit = document.entities.find(e => e.id === "atmel-time-light-on-0");
  digit.tags.push("owner-edit"); digit.material.color = "#ff5500";
  document.entities.push({ id: "owner-child", type: "box", parentId: digit.id });
  assert.equal(atmelClock(document, "main"), "23:59");
  const edited = commandsOn(document, updateAtmelClock(data, document, "light-on", "06:45"));
  assert.equal(atmelClock(edited, "light-on"), "06:45");
  assert.deepEqual(edited.entities.find(e => e.id === digit.id).transform, digit.transform);
  assert.equal(edited.entities.find(e => e.id === digit.id).material.color, "#ff5500");
  assert.ok(edited.entities.find(e => e.id === digit.id).tags.includes("owner-edit"));
  assert.equal(edited.entities.find(e => e.id === "owner-child").parentId, digit.id);
  for (const value of ["24:00", "12:60", "1:11", "-1:00", "", "12:30:00"]) assert.throws(() => updateAtmelClock(data, document, "light-on", value));
  assert.throws(() => buildCubxAtmel(data, "99:99"));
  assert.ok(document.entities.find(e => e.id === "atmel-time-light-on-0").transform.position[1] < document.entities.find(e => e.id === "atmel-time-light-off-0").transform.position[1], "editable light schedules match MenuDomo's engraved OFF/ON labels");
  assert.throws(() => updateAtmelClock(data, document, "unknown", "11:11"));
});

test("Studio freezes the visible pose and keeps foreign edits and hidden native actors through JSON", () => {
  const document = buildCubxAtmel(data), animated = commandsOn(document, atmelSequence(data, document, "open", 8, 0));
  animated.entities.push({ id: "owner-cube", type: "box", parentId: ATMEL_MACHINE, behaviors: [{ id: "owner-pulse", type: "spin", axis: "y", speed: 4 }] });
  const pose = atmelStudioPose(animated, 4.2);
  assert.equal(pose.entities.length, animated.entities.length);
  assert.deepEqual(pose.entities.find(e => e.id === "owner-cube"), animated.entities.find(e => e.id === "owner-cube"));
  const before = poses(animated, 4.2), after = poses(JSON.parse(JSON.stringify(pose)), 0);
  for (const e of animated.entities) { assert.equal(after.get(e.id).visible, before.get(e.id).visible); assert.ok(matrixError(after.get(e.id).matrix, before.get(e.id).matrix) < 1e-8, e.id); }
  const foreign = { ...document, id: "owner-world", label: "Owner's scene" };
  assert.equal(atmelState(foreign, 0).phase, "unavailable"); assert.deepEqual(atmelStudioPose(foreign, 99), foreign);
  assert.throws(() => atmelSequence(data, foreign, "open", 1, 0));
});
