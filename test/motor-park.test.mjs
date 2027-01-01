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

test("both time trials preserve the source colliders, ordered gates and authored rig for each vehicle",()=>{
  const ids=new Set();
  for(const world of ["ramps","valley"]) for(const car of Object.keys(vehicles)) {
    const free=buildMotorPark(source,world,car);
    const scene=buildMotorPark(source,world,car,true);
    validateStoredSceneDefinition(scene);
    assert.equal(free.rules,undefined);
    assert.equal(free.id,"archive-impreza-"+world);
    assert.equal(sceneCollection(scene.id),"archive");
    ids.add(scene.id);
    const surfaces = s=>s.entities.filter(e=>e.tags?.includes("park-surface"));
    assert.deepEqual(surfaces(scene),surfaces(free));
    const driver=scene.entities.find(e=>e.steering);
    assert.deepEqual(driver.steering,free.entities.find(e=>e.steering).steering);
    assert.equal(scene.rules.subjectId,driver.id);
    assert.deepEqual(scene.rules.spawn,{entityId:driver.id,position:driver.transform.position});
    const order=[...scene.rules.checkpoints,scene.rules.finish].map(g=>g.triggerId);
    assert.equal(order.length,world==="ramps"?6:11);
    assert.deepEqual(scene.entities.filter(e=>e.physics?.mode==="trigger").map(e=>e.id),order);
    assert.equal(scene.entities.filter(e=>e.tags?.includes("rally-arch")).length,order.length);
  }
  assert.equal(ids.size,8);
});

test("garage records survive slower retries and remain separate without persistent storage",async()=>{
  const {garageRecords}=await importBrowserModule(new URL("../src/garage-records.ts",import.meta.url));
  const records=garageRecords();
  records.save("valley.jeep",44);
  records.save("valley.jeep",58);
  assert.equal(records.read("valley.jeep"),44);
  assert.equal(records.read("valley.truck"),null);
  assert.equal(records.read("ramps.jeep"),null);
  records.save("valley.jeep",40);
  assert.equal(records.read("valley.jeep"),40);
});

const { addGarageRival, duelResult } = await importBrowserModule(new URL("../src/garage-duel.ts",import.meta.url));
const { buildRacinxOval } = await importBrowserModule(new URL("../src/racinx-oval.ts",import.meta.url));

test("Garage duels preserve solo gates and give each racer its own four-wheel rig and spawn",()=>{
  for (const world of ["ramps","valley","oval"]) for (const car of world==="oval"?["impreza"]:Object.keys(vehicles)) {
    const scene=world==="oval"?buildRacinxOval(source):buildMotorPark(source,world,car,true);
    const solo=structuredClone(scene.rules);
    addGarageRival(scene,source,world);
    validateStoredSceneDefinition(scene);
    assert.equal(sceneCollection(scene.id),"archive");
    const {subjects,...rules}=scene.rules;
    assert.deepEqual(rules,solo);
    assert.deepEqual(subjects.map(s=>s.id),["impreza-player","garage-rival"]);
    const wheels=new Set();
    for(const {id,spawn} of subjects){
      const rig=scene.entities.find(e=>e.id===id);
      assert.deepEqual(rig.transform.position,spawn.position);
      assert.equal(rig.physics.collider,"convex-hull");
      for(const wheel of rig.steering.vehicle.wheels){
        assert.ok(scene.entities.some(e=>e.id===wheel.entityId));
        wheels.add(wheel.entityId);
      }
    }
    assert.equal(wheels.size,8);
    assert.ok(Math.abs(subjects[0].spawn.position[0]-subjects[1].spawn.position[0])>3);
  }
});

test("Duel result uses finish times, never roster order or the number of gates alone",()=>{
  const standings=(a,b)=>[["garage-rival",a],["impreza-player",b]].map(([subjectId,t])=>({
    subjectId,run:{phase:t?"complete":"running",elapsedSeconds:t??15},
  }));
  assert.equal(duelResult(standings()),null);
  assert.deepEqual(duelResult(standings(14,13)),{winner:"player",seconds:13});
  assert.deepEqual(duelResult(standings(14)),{winner:"rival",seconds:14});
  assert.deepEqual(duelResult(standings(14,14)),{winner:"tie",seconds:14});
});
