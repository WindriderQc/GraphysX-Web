import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { validateStoredSceneDefinition } from "../server/scene-commands.mjs";
import { productAssetManifest } from "../scripts/product-assets.mjs";
import { sceneCollection } from "../src/content-collections.ts";

const { buildMotorPark, vehicles, vehicleFor } = await importBrowserModule(new URL("../src/motor-park.ts",import.meta.url));
const bytes = path => readFileSync(new URL("../"+path,import.meta.url));
const source = JSON.parse(bytes("public/assets/ports/impreza/manifest-v2.json"));
const data = JSON.parse(bytes("src/content/motor-park.json"));

test("the park preserves every triangle, original map and stable part URL",async()=>{
  const release=await productAssetManifest();
  const totals={};
  for(const part of Object.values(data.parts)) {
    const url="/assets/ports/"+part.id+".json";
    assert.ok(release.files.includes(url),url);
    const raw=bytes("public"+url);
    assert.equal(createHash("sha256").update(raw).digest("hex"),part.sha256);
    const {provenance,meshes:[mesh]}=JSON.parse(raw);
    assert.equal(provenance.sourceSha256,data.sources[part.file]);
    assert.equal(mesh.indices.length,part.triangles*3);
    assert.equal(mesh.positions.length,part.vertices*3);
    totals[part.file]=(totals[part.file]??0)+part.triangles;
    for(const m of mesh.materials) if(m.textureUrl) assert.ok(release.files.includes(m.textureUrl),m.textureUrl);
  }
  assert.deepEqual(totals,{"FreeCar.tvm":661,"GT4.tvm":8345,"Jeep.tvm":1560,
    "vehicle/truck.x":782,"vehicle/tire.x":168,"vehicle/terrain.dbo":2142,"vehicle/terrainbase.obj":1922});
  assert.equal(data.comparison.primera.maps[0],"PRIMERA.BMP");
  assert.deepEqual(data.comparison.gt4.objects.filter(([name])=>name.includes("wh fr")).map(o=>o[1]),[564,564]);
  assert.equal(data.sources["vehicle/terrain.dbo"],"23c02ae5763a4b6b854ae8cfd72e755b736256d0ac3eef4a9878bdc6f0fb2813");
});

test("the DBO's two sibling frames keep distinct scales and registration",()=>{
  const surfaces=buildMotorPark(source,"ramps","jeep").entities.filter(e=>e.tags?.includes("park-surface"));
  assert.equal(surfaces.length,6);
  for(const entity of surfaces) {
    const origin=data.surfaces.find(s=>entity.id==="park-"+s.key);
    const field=origin.key==="valley";
    assert.equal(entity.physics.collider,"trimesh");
    assert.deepEqual(entity.transform.scale,field?[5,1,5]:[1,1,1]);
    assert.equal(entity.transform.position[0],origin.pivot[0]*(field?5:1));
    assert.ok(Math.abs(entity.transform.position[1]-origin.pivot[1]+3.9+(field?data.frames.jumps[13]:0))<1e-6);
  }
});

test("all eight vehicle and composition choices are editable v2 scenes with a single live rig",()=>{
  assert.equal(vehicleFor("constructor"),"truck");
  for(const world of ["valley","ramps"]) for(const car of Object.keys(vehicles)) {
    const scene=buildMotorPark(source,world,car);
    validateStoredSceneDefinition(scene);
    assert.equal(sceneCollection(scene.id),"archive");
    const active=scene.entities.filter(e=>e.steering);
    assert.equal(active.length,1);
    assert.equal(active[0].label,vehicles[car]);
    assert.equal(scene.entities.filter(e=>e.tags?.includes("park-display")).length,3);
    const tires=active[0].steering.vehicle.wheels;
    assert.equal(tires.length,4);
    for(const [i,tire] of tires.entries()) {
      assert.equal(tire.steer,i<2);assert.equal(tire.driven,i>=2);
      assert.equal(Math.sign(tire.connection[2]),i<2?-1:1);
      assert.equal(Math.sign(tire.connection[0]),i%2?1:-1);
      const wheel=scene.entities.find(e=>e.id===tire.entityId);
      assert.ok(wheel && !wheel.parentId);
      assert.equal(wheel.asset.id,data.parts[data.wheels[car]?.[i]?.part??"tire"].id);
    }
  }
});
