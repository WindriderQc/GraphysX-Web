import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { productAssetManifest } from "../scripts/product-assets.mjs";
import { Quaternion, Vector3 } from "three";

const read = file => fs.readFileSync(new URL("../" + file, import.meta.url));
const json = file => JSON.parse(read(file));
const assembly = json("src/content/world1-assembly.json");
const world1 = json("src/content/world1-native-materials.json");
const evidence = json("scripts/fixtures/world1-suzanne-room.json");
const { buildWorld1TvmAssembly } = await importBrowserModule(new URL("../src/archive-world1-scene.ts", import.meta.url));
const {buildGateStudy, GATE_STUDIES, GATE_STUDY_MOVER} = await importBrowserModule(new URL("../src/archive-gate-studies.ts", import.meta.url));

test("World1 is a disjoint exact-coordinate partition of the master triangles and UV slots", async () => {
  const master = json("public" + world1.models.find(model => model.role === "terrain").url).meshes[0];
  const published = new Set((await productAssetManifest()).files);
  const used = [];
  const position = (mesh, vertex) => mesh.positions.slice(vertex * 3, vertex * 3 + 3);
  const uv = (mesh, vertex) => mesh.uvs.slice(vertex * 2, vertex * 2 + 2);
  assert.equal(assembly.masterTriangles, 528);
  for (const part of assembly.parts) {
    const payload = json("public" + part.url), mesh = payload.meshes[0];
    const source = world1.models.find(model => model.role === part.role);
    assert.equal(payload.sourceSha256, source.sha256);
    assert.equal(part.sourceFaces.length, source.triangles);
    assert.deepEqual(part.sourceFaces, payload.provenance.sourceFaces);
    assert.ok(published.has(part.url));
    for (const [i, face] of part.sourceFaces.entries()) {
      used.push(face);
      const masterGroup = master.groups.find(g => face * 3 >= g.start && face * 3 < g.start + g.count);
      const group = mesh.groups.find(g => i * 3 >= g.start && i * 3 < g.start + g.count);
      assert.deepEqual(mesh.materials[group.materialIndex], master.materials[masterGroup.materialIndex]);
      const a = mesh.indices.slice(i * 3, i * 3 + 3), b = master.indices.slice(face * 3, face * 3 + 3);
      for (let vertex = 0; vertex < 3; vertex++) {
        assert.deepEqual(position(mesh, a[vertex]), position(master, b[vertex]));
        assert.deepEqual(uv(mesh, a[vertex]), uv(master, b[vertex]));
      }
    }
  }
  assert.deepEqual(used.sort((a,b) => a-b), Array.from({length:528}, (_,i) => i));
  const [upper, lower] = assembly.parts.filter(part => part.opening).map(part => part.opening);
  assert.equal(upper.rim.length,32);
  assert.equal(lower.rim.length,32);
  assert.ok(upper.center[0] - lower.center[0] > 11);
  assert.ok(assembly.dock[2] > 33 && assembly.dock[2] < 34);
});

test("the World1 TVM composition keeps all five loaded poses independent of the Web ride", () => {
  const view = buildWorld1TvmAssembly();
  const models = view.entities.filter(entity => entity.type === "model");
  assert.equal(models.length, 5);
  assert.equal(view.rules, undefined);
  for (const entity of models) {
    const pose = evidence.tvm.find(item => item.file === entity.label);
    assert.deepEqual(pose.position, [0, 0, 0]);
    assert.deepEqual(pose.rotation, [0, 0, 0]);
    assert.deepEqual(pose.scale, [1, 1, 1]);
    const center = pose.bounds.map(([min,max], axis) => (min+max)/2 * (axis === 2 ? -1 : 1));
    assert.ok(new Vector3(...center).distanceTo(new Vector3(...entity.transform.position)) < .00001);
    assert.equal(entity.behaviors, undefined);
    assert.equal(entity.physics, undefined);
  }
  assert.equal(models.reduce((sum, entity) => sum + evidence.tvm.find(t => t.file === entity.label).triangles, 0), 528);
});

test("Common Room has five complete faces, with the entire top open to the sky", () => {
  const scenes = json("src/content/common-scenes.json").scenes;
  const shell = scenes.find(s => s.source === "common/room.tvm");
  const sky = scenes.find(s => s.source === "common/sky.tvm");
  const counts = [0,0,0,0,0];
  const planes = [[0,-12.5],[0,12.5],[1,0],[2,-12.5],[2,12.5]];
  for (let i=0; i<shell.indices.length; i+=3) {
    const face = shell.indices.slice(i,i+3);
    const side = planes.findIndex(([axis, offset]) => face.every(n => Math.abs(shell.positions[3*n+axis] - offset) < .00001));
    assert.ok(side >= 0);
    counts[side]++;
  }
  assert.deepEqual(counts, [50,50,50,50,50]);
  assert.equal(evidence.tvm.find(t => t.file === "room.tvm").triangles, shell.indices.length / 3);
  assert.equal(evidence.tvm.find(t => t.file === "sky.tvm").triangles, sky.indices.length / 3);
  for (let i = 0; i < sky.positions.length; i+=3) {
    assert.ok(Math.abs(Math.hypot(...sky.positions.slice(i,i+3)) - 1) < .00001);
  }
});

test("the three recovered Blender studies retain source pivots, keyed motion and every published model", async () => {
  const lineage = json("src/content/blender-gate-studies.json").xLineage;
  assert.equal(lineage.sameLocalMeshAndFrame,true);
  assert.equal(lineage.bodyAnimation,false);
  assert.equal(lineage.animatedSha256,json("src/content/stockroom-scenes.json").gateAnimation.sha256);
  assert.deepEqual(GATE_STUDIES.map(study => study.objects.length),[8,12,12]);
  assert.deepEqual(GATE_STUDIES.map(study => study.animation.positions.length),[100,251,201]);
  assert.deepEqual(GATE_STUDIES.map(study => study.animation.owner),["GateBlock","GateBlock","Armature"]);
  const published = new Set((await productAssetManifest()).files);
  for (const study of GATE_STUDIES) {
    const document = buildGateStudy(study);
    assert.equal(study.fps,24);
    assert.equal(study.xVertexCorrespondence.matched,96);
    assert.ok(study.xVertexCorrespondence.maxDistance<.000002);
    assert.equal(document.entities.filter(entity => entity.type === "model").length,study.objects.length);
    for (const object of study.objects) {
      assert.ok(published.has(object.url));
      const bytes = read("public" + object.url).toString("utf8").replace(/\r\n/g,"\n");
      assert.equal(createHash("sha256").update(bytes).digest("hex"), object.sha256);
      const asset = JSON.parse(bytes);
      assert.equal(asset.bounds,undefined,"The original object pivot must survive model loading");
      assert.equal(asset.meshes[0].indices.length / 3,object.triangles);
      const model = document.entities.find(entity => entity.asset?.url === object.url);
      assert.deepEqual(model.transform.position,object.position);
    }
    const gate = document.entities.find(entity => entity.id === GATE_STUDY_MOVER);
    assert.deepEqual(gate.behaviors[0].positions,study.animation.positions);
    assert.deepEqual(gate.behaviors[0].positions[0].slice(1),gate.transform.position);
    assert.equal(gate.physics.collider,"convex-hull");
    assert.equal(gate.behaviors[0].durationSeconds,(study.lastFrame-study.firstFrame)/24);
    if (study.curve) assert.deepEqual(document.entities.find(entity => entity.id === "blender-gate-path").path.points,study.curve.points);
  }
});

test("the active BallZ2015 gate actor replays the TV3D samples once and preserves the companion CubX actor", async () => {
  const recovered = json("src/content/ballz2015-actors.json");
  const {ballz2015HostEntities, BALLZ2015_GATE_ACTOR, BALLZ2015_CUBX_ACTOR} =
    await importBrowserModule(new URL("../src/ballz2015-host-scene.ts", import.meta.url));
  const {sampleKeyframeTrack} = await importBrowserModule(new URL("../src/agent-world-motion.ts", import.meta.url));
  const entities = ballz2015HostEntities();
  const gate = entities.find(entity => entity.id === BALLZ2015_GATE_ACTOR);
  const [track] = gate.behaviors;
  assert.equal(gate.physics, undefined, "The native gate is a render actor with no Newton body in this host");
  assert.equal(track.positions.length, 250);
  assert.equal(track.durationSeconds, 249 / 24);
  assert.equal(track.loop, false);
  assert.deepEqual(gate.transform.position, track.positions[0].slice(1));
  const measurements = json("scripts/fixtures/prototypes/ballz2015-gate-actors-tv3d.json");
  for (const sample of measurements.actors[0].samples) {
    const actual = new Vector3();
    sampleKeyframeTrack(track, sample.elapsed, actual, new Quaternion());
    const expected = new Vector3(sample.matrix[12], sample.matrix[13], -sample.matrix[14]);
    assert.ok(actual.distanceTo(expected) < .00002);
  }
  const model = json("public" + gate.asset.url);
  assert.equal(model.meshes[0].indices.length / 3, 188);
  assert.deepEqual(model.meshes[0].materials[0].color, [.006576, .008375, .64, 1]);
  assert.ok(new Set((await productAssetManifest()).files).has(gate.asset.url));
  const cubx = entities.find(entity => entity.id === BALLZ2015_CUBX_ACTOR);
  assert.deepEqual(cubx.transform.position, [20, 5, -10]);
  assert.deepEqual(cubx.transform.scale, [.1, .1, .1]);
  assert.equal(entities.filter(entity => entity.id.startsWith(BALLZ2015_CUBX_ACTOR + "-node-")).length, 69);
  assert.equal(entities.filter(entity => entity.id.startsWith(BALLZ2015_CUBX_ACTOR + "-mesh-")).length, 44);
  assert.ok(Math.abs(recovered.world1.assembly.slope - 2 / 3) > .25);
});


test("the earlier BallZ2015 host preserves the distinct C++ composition and native TVM origins", async () => {
  const source = json("src/content/ballz2015-early.json");
  const { buildBallz2015Early, BALLZ2015_EARLY_ID, earlyChaseOffset, earlyRingEntity, earlyRingIndex, encodeEarlyRingXml } = await importBrowserModule(new URL("../src/ballz2015-early-scene.ts", import.meta.url));
  const scene = buildBallz2015Early();
  const entity = id => scene.entities.find(object => object.id === id);
  assert.equal(scene.id, BALLZ2015_EARLY_ID);
  assert.equal(scene.rules.completion, "manual");
  assert.deepEqual(scene.rules.finish, { triggerId: "early-finish", contact: true, resetPosition: [0,.1,0] });
  assert.equal(scene.rules.collectibles.requiredToFinish, false);
  assert.equal(scene.rules.collectibles.proximityRadius, .07);
  assert.equal(scene.rules.collectibles.targetCount, undefined);
  assert.deepEqual([entity("early-ref-cube").transform.position, entity("early-ref-model").transform.position], [[4,1,0], [8,1,0]]);
  assert.equal(entity("early-ref-cube").geometry.width, 1);
  assert.deepEqual(entity("early-test-kinematic").transform.position, [2,2,-2]);
  assert.equal(entity("early-test-kinematic").geometry.width, .5);
  assert.equal(entity("early-test-kinematic").physics.mode, "dynamic");
  assert.equal(entity("early-test-kinematic").physics.mass, 2);
  assert.equal(entity("early-airplane-path").visible, undefined);
  assert.equal(entity("early-airplane-path").material.color, "#ffffff");
  const cycle = scene.environment.dayNight;
  assert.deepEqual([cycle.cycleSeconds, cycle.phaseOffset, cycle.day.sky, cycle.night.sky], [43.2,0,"skyx","clearnight"]);
  assert.deepEqual(entity("early-column-0").transform.position, [2,-8,-7]);
  assert.deepEqual(entity("early-pile-5-0").transform.position, [-5,7,0]);
  assert.equal(scene.entities.filter(object => object.id.startsWith("early-ring-")).length, 60);
  const draft = json("src/content/ballz-ring-field.json").find(entry => entry.id === "draft");
  const sourceRings = scene.entities.filter(object => object.id.startsWith("early-ring-"));
  const recorded = earlyRingEntity(60, [1.25,-.375,2.5], true);
  const xml = encodeEarlyRingXml([...sourceRings, recorded].map(ring => ring.transform.position));
  const points = [...xml.matchAll(/<point x="([^"]+)" y="([^"]+)" z="([^"]+)" \/>/g)].map(match => match.slice(1).map(Number));
  assert.ok(xml.startsWith('<?xml version="1.0" ?>\n<Spline>'));
  assert.deepEqual(points.slice(0,60), draft.points);
  assert.deepEqual(points.at(-1), [1.25,-.375,-2.5]);
  assert.deepEqual(recorded.tags, ["ballz2015-early", "recorded-anneau", "early-collectible"]);
  assert.equal(recorded.physics.mode, "trigger");
  assert.equal(earlyRingIndex(recorded.id),60);
  assert.equal(earlyRingIndex("early-ring-copy"),null);
  assert.deepEqual(earlyChaseOffset, [0,.3,.15]);
  assert.equal(scene.entities.filter(object => object.id.startsWith("early-flyer-")).length, 8);
  assert.equal(scene.entities.filter(object => object.id.startsWith("early-pile-")).length, 21);
  assert.deepEqual(entity("early-planet-mars").transform.position, [-25,15,0]);
  assert.equal(entity("early-planet-mars").geometry.radius, 12);
  assert.equal(entity("early-planet-earthclouds").material.texture.id, "earth-clouds-alpha");
  const { buildArchiveMilkyWay } = await importBrowserModule(new URL("../src/archive-milkyway.ts", import.meta.url));
  const milkyWay = buildArchiveMilkyWay("archive-voie-lactee");
  assert.equal(milkyWay.entities.find(object => object.id === "voie-lactee-clouds").material.texture.id, "earth-clouds-alpha");
  const clouds = json("scripts/fixtures/prototypes/archive-cloud-alpha.json"), png = read("public" + clouds.url);
  assert.equal(createHash("sha256").update(png).digest("hex"), clouds.sha256);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[25]], [2048, 1024, 6]);
  assert.equal(entity("early-airplane-carrier").behaviors[0].speed, 4);
  assert.equal(scene.joints.length, 1);
  assert.equal(source.corridorMatches, 0);
  const published = new Set((await productAssetManifest()).files);
  assert.ok(published.has(clouds.url));
  for (const model of source.models) {
    const payload = json("public" + model.url);
    assert.equal(payload.bounds, undefined, "Native vertices must retain their authored origin");
    assert.equal(payload.sourceSha256, model.sourceSha256);
    assert.equal(payload.meshes[0].indices.length / 3, model.triangles);
    assert.ok(published.has(model.url), model.url);
  }
});
