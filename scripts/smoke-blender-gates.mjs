import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, namedSave, readStoredScene, sceneDocument, selectStudioObject } from "./studio-smoke-helpers.mjs";

const source = JSON.parse(await fs.readFile(new URL("../src/content/blender-gate-studies.json",import.meta.url),"utf8"));
const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4188/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/blender-gates");
await fs.mkdir(output,{recursive:true});
const profile = await fs.mkdtemp(path.join(output,"gate-browser-"));
const errors = [], receipts = [];
let context, page;

async function open(url) {
  context = await launchPersistentSmokeContext(profile,{viewport:{width:1440,height:960},reducedMotion:"reduce"});
  page = applySmokeTimeout(await context.newPage());
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",message=>{if(message.type()==="error") errors.push(message.text());});
  await page.goto(url);
}
async function ready(study) {
  await page.waitForFunction(id=>{
    const app=JSON.parse(window.render_game_to_text?.()??"{}").application;
    return app?.ready&&app.selected===id;
  },study.id);
}
async function measure(id, expectedKeys, steps=95) {
  const result=await page.evaluate(({id,steps})=>{
    const api=window.__GRAPHYSX__;
    api.pause(true);
    const body=api.query({ids:[id]})[0];
    const entity=api.exportDocument().entities.find(e=>e.id===id);
    const track=entity.behaviors.find(behavior=>behavior.type==="keyframes");
    const samples=[];
    for(let step=0;step<steps;step++){
      const moved=api.step(1/24);if(!moved.ok)throw Error(moved.error);
      const time=api.state().elapsedSeconds%track.durationSeconds;
      const keys=track.positions,next=keys.findIndex(key=>key[0]>time);
      const a=keys[Math.max(0,next<0?keys.length-1:next-1)],b=next<0?a:keys[next];
      const fraction=a===b?0:(time-a[0])/(b[0]-a[0]);
      const expected=a.slice(1).map((value,axis)=>value+(b[axis+1]-value)*fraction);
      const actual=api.query({ids:[id]})[0].position;
      samples.push({time,actual,error:Math.hypot(...actual.map((value,axis)=>value-expected[axis]))});
    }
    return {track,mode:body.physics.mode,collider:body.physics.collider.effective,samples};
  },{id,steps});
  assert.equal(result.mode,"kinematic");
  assert.equal(result.collider,"convex-hull");
  assert.equal(result.track.positions.length,expectedKeys);
  assert.ok(Math.max(...result.samples.map(s=>s.error))<.002);
  assert.ok(Math.max(...result.samples.map(s=>Math.hypot(...s.actual.map((value,axis)=>value-result.samples[0].actual[axis]))))>.2);
  return result;
}
async function coldSave(objectId,name,modelCount,keys) {
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(({id,count})=>window.__GRAPHYSX__?.query({type:"model"}).length===count&&
    window.__GRAPHYSX__.query({ids:[id]})[0]?.physics?.collider?.effective==="convex-hull",{id:objectId,count:modelCount});
  await selectStudioObject(page,objectId);
  await page.getByLabel("Nom de l’objet",{exact:true}).fill(name+" · ma version");
  await page.getByLabel("Nom de l’objet",{exact:true}).press("Tab");
  const document=await sceneDocument(page);
  assert.equal(document.entities.find(e=>e.id===objectId).label,name+" · ma version");
  await namedSave(page,name);
  assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page,name))),canonicalScene(document));
  const saved=page.url();await context.close();await open(saved);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(({id,world,count})=>{
    const api=window.__GRAPHYSX__,models=api?.query({type:"model"})??[];
    return api?.state()?.world.id===world&&models.length===count&&models.every(m=>m.asset?.status==="ready")&&
      api.query({ids:[id]})[0]?.physics?.collider?.effective==="convex-hull";
  },{id:objectId,world:document.id,count:modelCount});
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(document));
  const sample=await measure(objectId,keys);
  receipts.push({name,cold:true,error:Math.max(...sample.samples.map(s=>s.error))});
}

try {
  await open(new URL("?intro=0",base).href);
  await page.click(".gx-go-archive");
  await page.click('[data-scene-id="archive-gate-studies"]');
  for(const study of source.studies){
    await page.selectOption("[data-gate-study]",study.id);
    await ready(study);
    const objects=await page.evaluate(()=>window.__GRAPHYSX__.exportDocument().entities.filter(e=>e.tags?.includes("source-object")));
    assert.equal(objects.length,study.objects.length);
    for(const sourceObject of study.objects){
      const actual=objects.find(e=>e.label===sourceObject.name);
      assert.ok(Math.hypot(...actual.transform.position.map((value,axis)=>value-sourceObject.position[axis]))<.000001);
      assert.equal(actual.asset.url,sourceObject.url);
    }
    const sample=await measure("blender-gate-gateblock",study.animation.positions.length);
    assert.equal(JSON.stringify(sample.track.positions),JSON.stringify(study.animation.positions));
    receipts.push({study:study.id,models:objects.length,frames:sample.track.positions.length,error:Math.max(...sample.samples.map(s=>s.error))});
    await page.click("[data-gate-camera]");
    const pose=await page.evaluate(()=>{
      const h=window.__GRAPHYSX_HOST__;
      return {p:h.camera.position.toArray(),fov:h.camera.fov};
    });
    assert.ok(Math.hypot(...pose.p.map((value,axis)=>value-study.camera.position[axis]))<.002);
    assert.ok(Math.abs(pose.fov-study.camera.fov)<.002);
    await page.click("[data-gate-frame]");await drawStudio(page);
    await page.screenshot({path:path.join(output,study.id+".png")});
  }
  const selected=source.studies.at(-1);
  await page.click("[data-gate-restart]");await ready(selected);
  await page.waitForFunction(()=>!window.__GRAPHYSX__.state().paused);
  await page.click("[data-gate-play]");
  assert.equal(await page.evaluate(()=>window.__GRAPHYSX__.state().paused),true);
  await page.setViewportSize({width:390,height:844});await drawStudio(page);
  await page.screenshot({path:path.join(output,"gate-studies-mobile.png")});
  await page.setViewportSize({width:1440,height:960});
  await page.click("[data-gate-studio]");
  await coldSave("blender-gate-gateblock","Scene2 Armature",selected.objects.length,selected.animation.positions.length);
  await drawStudio(page);await page.screenshot({path:path.join(output,"gate-studio-cold.png")});

  await page.goto(new URL("?app=native-games&profile=scene3d-suzanne2",base).href);
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text?.()??"{}").application?.ready);
  assert.equal(await page.locator("[data-ng-gate-mode]").inputValue(),"source");
  await page.waitForFunction(()=>window.__GRAPHYSX__.query({ids:["suzanne2-boned-gate","suzanne2-airplane"]})
    .every(e=>e.physics?.collider?.effective==="trimesh"));
  const loader = await page.evaluate(()=>{
    const api=window.__GRAPHYSX__, ids=["suzanne2-boned-gate","suzanne2-airplane"];
    const read=()=>api.query({ids}).map(e=>({id:e.id,pose:e.position,mode:e.physics.mode,collider:e.physics.collider.effective}));
    const before=read();
    api.pause(true);
    for (let i=0;i<120;i++) api.step(1/60);
    return {before,after:read()};
  });
  assert.equal(loader.before.length,2);
  assert.ok(loader.before.every(body=>body.mode==="static"&&body.collider==="trimesh"));
  assert.deepEqual(loader.after,loader.before);
  assert.deepEqual(loader.before.find(e=>e.id==="suzanne2-boned-gate").pose,[-48,12,-12]);
  receipts.push({study:"suzanne2-loader-v1-3",...loader});
  await page.selectOption("[data-ng-gate-mode]","xml");
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text?.()??"{}").application?.ready &&
    window.__GRAPHYSX__.query({ids:["suzanne2-boned-gate"]})[0]?.physics?.mode==="dynamic");
  assert.equal(new URL(page.url()).searchParams.get("gate"),"xml");
  const original=await page.evaluate(()=>window.__GRAPHYSX__.exportDocument().entities.find(e=>e.id==="suzanne2-boned-gate"));
  assert.equal(original.physics.mode,"dynamic");
  assert.equal(original.physics.mass,1);
  assert.equal(original.physics.principalInertia.length,3);
  assert.ok(original.physics.principalInertia.every(value => Math.abs(value - .672) < 1e-9));
  assert.ok(!original.behaviors?.length);
  assert.equal(original.asset.url, "/assets/ports/suzanne2-boned-gate-tv3d-v1.json");
  assert.deepEqual(original.transform.scale, [2.4, 2.4, 2.4]);
  await page.waitForFunction(() => window.__GRAPHYSX__.query({ids:["suzanne2-boned-gate"]})[0]?.physics?.collider?.effective === "convex-hull");
  const sourceGate = await page.evaluate(() => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    api.pause(true);
    const root = world.getEntityObject("suzanne2-boned-gate");
    root.updateWorldMatrix(true, true);
    let center, vertices;
    root.traverse(object => {
      if (!object.isMesh) return;
      vertices = object.geometry.getAttribute("position").count;
      if (!object.geometry.getAttribute("normal")) throw Error("TV3D normals missing");
      object.geometry.computeBoundingBox();
      center = root.worldToLocal(object.localToWorld(object.geometry.boundingBox.getCenter(root.position.clone()))).toArray();
    });
    const before = root.position.y;
    api.step(.35);
    return { center, vertices, fall: before - root.position.y };
  });
  assert.equal(sourceGate.vertices,296);
  assert.ok(sourceGate.center.every((value, axis) => Math.abs(value - [-2.5, .2, -3.5][axis]) < .002), JSON.stringify(sourceGate));
  assert.ok(sourceGate.fall > .5, JSON.stringify(sourceGate));
  receipts.push({study:"suzanne2-xml-mass-1", inertia:original.physics.principalInertia, ...sourceGate});
  await page.selectOption("[data-ng-gate-mode]","animated");
  const animatedReady=()=>page.waitForFunction(()=>{
    const api=window.__GRAPHYSX__,gate=api?.query({ids:["suzanne2-boned-gate"]})[0];
    return JSON.parse(window.render_game_to_text?.()??"{}").application?.ready&&gate?.physics?.mode==="kinematic"&&gate.physics.collider?.effective==="convex-hull";
  });
  await animatedReady();
  assert.equal(new URL(page.url()).searchParams.get("gate"),"animated");
  await page.reload();
  await animatedReady();
  assert.equal(new URL(page.url()).searchParams.get("gate"),"animated");
  assert.equal(await page.locator("[data-ng-gate-mode]").inputValue(),"animated");
  await page.click("[data-ng-play]");
  const race=await measure("suzanne2-boned-gate",200);
  const rules=await page.evaluate(()=>window.__GRAPHYSX__.rules.status());
  assert.equal(rules.collectibleCount,15);assert.equal(rules.collectibleTarget,2);
  assert.ok(Math.max(...race.samples.map(s=>s.actual[1]))-Math.min(...race.samples.map(s=>s.actual[1]))>1.6);
  receipts.push({study:"suzanne2-race",frames:race.track.positions.length,rules:rules.collectibleTarget,mode:race.mode});
  await page.click("[data-ng-menu]");
  const count=await page.evaluate(()=>window.__GRAPHYSX__.query({type:"model"}).length);
  await page.click("[data-ng-studio]");
  await coldSave("suzanne2-boned-gate","Suzanne 2 animée",count,200);
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(output,"blender-gates.json"),JSON.stringify({base,passed:true,receipts,errors},null,2));
  console.log("PASS Blender gate studies, three source compositions, 552 keys, original cameras, optional Suzanne2 X playback and two cold saves");
} catch(error){
  await page?.screenshot({path:path.join(output,"blender-gates-failure.png")}).catch(()=>{});
  await fs.writeFile(path.join(output,"blender-gates-failure.json"),JSON.stringify({error:error.message,receipts,errors},null,2));
  throw error;
} finally {await context?.close();}
