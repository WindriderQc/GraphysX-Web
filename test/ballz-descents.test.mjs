import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import { build } from "vite";
import { validateStoredSceneDefinition } from "../server/scene-commands.mjs";

const result = await build({configFile:false,logLevel:"silent",build:{
  write:false,minify:false,lib:{entry:"src/ballz-descents.ts",formats:["es"]}
}});
const code = (Array.isArray(result)?result[0]:result).output.find(c=>c.type==="chunk").code;
const { buildDescent, nextDescent } = await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
const data = url => JSON.parse(readFileSync(new URL("../public"+url,import.meta.url),"utf8"));
const source = data("/assets/ports/archive-ballz-tracks-v3.json");

test("nine independent Web routes use the archived exports and require three rings", () => {
  const tracks = ["level-slides","slide-bump","level-steps","slide-bump-gridtex",
    "slide1-atmel-active","ballz-track1","slide1-stockroom-revision","slide1a-legacy-active","level1-ballz2015"];
  for (const [i,id] of tracks.entries()) {
    const doc = buildDescent(source,id);
    validateStoredSceneDefinition(JSON.parse(JSON.stringify(doc)));
    assert.equal(doc.id,"descent-"+id);
    assert.equal(doc.rules.presentation.sourceId,doc.id);
    assert.equal(doc.rules.collectibles.requiredToFinish,true);
    assert.equal(doc.entities.filter(e=>e.tags?.includes("collectible")).length,3);
    const slope = doc.entities.find(e=>e.id==="slope");
    assert.equal(slope.asset.url,source.models.find(m=>m.id===id).url);
    assert.equal(slope.physics?.collider,id==="level-steps"?undefined:"trimesh");
    assert.equal(nextDescent(id),tracks[i+1]);
  }
  assert.deepEqual(new Set(tracks),new Set([...source.ids,"slide1-stockroom-revision"]));
  assert.equal(nextDescent("missing"),undefined);
  assert.throws(()=>buildDescent(source,"ball-tvm-atmel"),/Unknown descent/);
});

test("all 200 Level.Steps vertices lie on the corners of their oriented solid", () => {
  const model = source.models.find(m=>m.id==="level-steps");
  const {anchor,displayScale} = model.normalization;
  const {positions} = data(model.url).meshes[0];
  assert.equal(positions.length,600);
  const doc = buildDescent(source,model.id);
  for (let i=0; i<200; i++) {
    const v = new Vector3().fromArray(positions,i*3).sub(new Vector3(...anchor)).multiplyScalar(displayScale);
    const box = doc.entities.find(e=>e.id==="tread-"+Math.floor(i/20));
    const {position,rotationDegrees} = box.transform;
    const inverse = new Quaternion().setFromEuler(new Euler(...rotationDegrees.map(MathUtils.degToRad))).invert();
    // The loader reflects Z before the course's -90° Y rotation.
    const local = new Vector3(v.z,v.y,v.x).sub(new Vector3(...position)).applyQuaternion(inverse);
    for (const [axis,dimension] of ["width","height","depth"].entries()) {
      assert.ok(Math.abs(Math.abs(local.getComponent(axis))-box.geometry[dimension]/2)<.0002, i+" "+dimension);
    }
  }
});
