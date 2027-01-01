import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, namedSave, readStoredScene, sceneDocument, selectStudioObject } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4188/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/world1-studio");
await fs.mkdir(output,{recursive:true});
const profile = await fs.mkdtemp(path.join(output,"world1-browser-"));
const errors=[];
let context,page;
async function open(url) {
  context=await launchPersistentSmokeContext(profile,{viewport:{width:1440,height:960},reducedMotion:"reduce"});
  page=applySmokeTimeout(await context.newPage());
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",message=>{if(message.type()==="error")errors.push(message.text());});
  await page.goto(url);
}
async function ready() {
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(()=>{
    const api=window.__GRAPHYSX__,models=api?.query({tag:"archive-mesh"})??[];
    return api?.state()?.world.id==="archive-world1"&&models.length===5&&models.every(model=>
      model.asset?.status==="ready"&&model.physics?.collider?.effective===(model.id==="world1-elevator"?"convex-hull":"trimesh"));
  });
}
try {
  await open(new URL("?intro=0",base).href);
  await page.click(".gx-go-archive");
  await page.click('[data-scene-id="archive-world1-tvm"]');
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(()=>{
    const models=window.__GRAPHYSX__.query({tag:"archive-mesh"});
    return models.length===5 && models.every(m=>m.asset?.status==="ready");
  });
  const native=await sceneDocument(page);
  assert.equal(native.id,"archive-world1-tvm");
  assert.equal(native.rules,undefined);
  assert.equal(native.entities.filter(e=>e.type==="model").length,5);
  assert.ok(native.entities.every(e=>!e.behaviors?.length&&!e.physics));
  const lift=await page.evaluate(()=>{
    const h=window.__GRAPHYSX_HOST__;
    const o=h.world.getEntityObject("world1-elevator");
    const bounds=[];
    o.traverse(node=>{
      if(!node.isMesh)return;
      node.geometry.computeBoundingBox();
      const box=node.geometry.boundingBox.clone().applyMatrix4(node.matrixWorld);
      bounds.push([box.min.toArray(),box.max.toArray()]);
    });
    return bounds;
  });
  assert.equal(lift.length,1);
  const expected=[[-4.69439,-13.907394,-14.71765],[4.976417,-13.477552,-8.145281]];
  assert.ok(lift[0].every((corner,i)=>corner.every((v,j)=>Math.abs(v-expected[i][j])<.0001)),JSON.stringify(lift));
  await drawStudio(page);
  await page.screenshot({path:path.join(output,"world1-tvm.png")});
  await page.click('[data-archive-action="source-camera"]');
  const target=await page.evaluate(()=>window.__GRAPHYSX_HOST__.orbitTarget.toArray());
  assert.ok(target.every((v,j)=>Math.abs(v-(expected[0][j]+expected[1][j])/2)<.0001));
  await drawStudio(page);
  await page.screenshot({path:path.join(output,"world1-tvm-lift.png")});
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(native));
  await page.goto(new URL("?intro=0",base).href);
  await page.click(".gx-go-archive");
  await page.click('[data-scene-id="archive-world1-studio"]');
  await ready();
  await page.locator('[data-archive-action="dock"]').waitFor();
  assert.ok(await page.evaluate(()=>document.querySelector(".gx-archive-workbench").getBoundingClientRect().top >= document.querySelector(".gx-studio-tools").getBoundingClientRect().bottom));
  const original = await sceneDocument(page);
  const stops = original.entities.find(entity=>entity.id==="world1-elevator").behaviors[0].positions;
  for (const [action, index] of [["source-camera",0],["dock",2]]) {
    await page.click(`[data-archive-action="${action}"]`);
    await drawStudio(page);
    const distance = await page.evaluate(target=>{
      const camera=window.__GRAPHYSX_HOST__.camera;
      const direction=camera.getWorldDirection(camera.position.clone());
      return direction.distanceTo(camera.position.clone().fromArray(target).sub(camera.position).normalize());
    },stops[index].slice(1));
    assert.ok(distance<.001,action+" camera faces the station");
    await page.screenshot({path:path.join(output,`world1-${action}.png`)});
  }
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(original));
  await selectStudioObject(page,"world1-elevator");
  await page.getByLabel("Nom de l’objet",{exact:true}).fill("Ascenseur · ma version");
  await page.getByLabel("Nom de l’objet",{exact:true}).press("Tab");
  const document=await sceneDocument(page);
  const elevator=document.entities.find(entity=>entity.id==="world1-elevator");
  assert.equal(elevator.label,"Ascenseur · ma version");
  assert.equal(elevator.behaviors[0].carryContacts,true);
  assert.equal(document.rules.checkpoints.length,2);
  await namedSave(page,"Mon World1");
  assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page,"Mon World1"))),canonicalScene(document));
  const url=page.url();await context.close();await open(url);await ready();
  await page.locator('[data-archive-action="dock"]').waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(document));
  const moved=await page.evaluate(()=>{
    const api=window.__GRAPHYSX__;
    api.pause(true);
    const before=api.query({ids:["world1-elevator"]})[0].position;
    for(let i=0;i<900;i++)api.step(1/60);
    const after=api.query({ids:["world1-elevator"]})[0].position;
    return Math.hypot(...before.map((n,axis)=>n-after[axis]));
  });
  assert.ok(moved>8,"the cold saved scene retains the elevator ride");
  await drawStudio(page);await page.screenshot({path:path.join(output,"world1-studio-cold.png")});
  assert.deepEqual(errors,[]);
  console.log("PASS World1 original components, Studio edit, named save and cold elevator motion");
} catch(error) {
  await page?.screenshot({path:path.join(output,"world1-studio-failure.png")}).catch(()=>{});
  throw error;
} finally {await context?.close();}
