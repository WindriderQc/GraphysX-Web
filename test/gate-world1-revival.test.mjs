import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { productAssetManifest } from "../scripts/product-assets.mjs";

const read = file => fs.readFileSync(new URL("../" + file, import.meta.url));
const json = file => JSON.parse(read(file));
const assembly = json("src/content/world1-assembly.json");
const world1 = json("src/content/world1-native-materials.json");
const {buildGateStudy, GATE_STUDIES, GATE_STUDY_MOVER} = await importBrowserModule(new URL("../src/archive-gate-studies.ts", import.meta.url));
const {composeArchiveWorld1} = await importBrowserModule(new URL("../src/archive-world1-scene.ts", import.meta.url));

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

test("World1 uses five native pieces once, exact static contacts, measured apertures and one moving platform", () => {
  let definition;
  composeArchiveWorld1({create: value => { definition = value; return {ok:true}; }});
  const models = definition.entities.filter(entity => entity.type === "model");
  assert.equal(models.length,5);
  assert.equal(models.filter(model => model.physics.collider === "trimesh").length,4);
  const elevator = models.find(model => model.id === "world1-elevator");
  assert.equal(elevator.physics.collider,"convex-hull");
  assert.equal(elevator.physics.mode,"kinematic");
  assert.equal(elevator.behaviors[0].carryContacts,true);
  assert.deepEqual(elevator.behaviors[0].positions[0].slice(1),elevator.transform.position);
  const sensor = definition.entities.find(entity => entity.id === "world1-hole-gate-1");
  assert.equal(definition.rules.spawn.position[0],sensor.transform.position[0]);
  assert.ok(!definition.entities.some(entity => entity.id.startsWith("world1-slab-")));
});

test("the three recovered Blender studies retain source pivots, keyed motion and every published model", async () => {
  assert.deepEqual(GATE_STUDIES.map(study => study.objects.length),[8,12,12]);
  assert.deepEqual(GATE_STUDIES.map(study => study.animation.positions.length),[100,251,201]);
  assert.deepEqual(GATE_STUDIES.map(study => study.animation.owner),["GateBlock","GateBlock","Armature"]);
  const published = new Set((await productAssetManifest()).files);
  for (const study of GATE_STUDIES) {
    const document = buildGateStudy(study);
    assert.equal(study.fps,24);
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
