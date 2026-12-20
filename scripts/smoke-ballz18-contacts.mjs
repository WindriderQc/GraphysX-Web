import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, enterCompleteStudio, namedSave, readStoredScene, sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4210/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/ballz18-contacts");
await fs.mkdir(output, {recursive:true});
const profile = await fs.mkdtemp(path.join(output,"level01-"));
const errors = [], receipts = [];
let context, page;
async function open(url) {
  context = await launchPersistentSmokeContext(profile, {viewport:{width:1440,height:960},reducedMotion:"reduce"});
  page = applySmokeTimeout(await context.newPage());
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("response", r => { if (r.status() >= 400) errors.push(r.status()+" "+r.url()); });
  await page.goto(url);
}

async function contacts(label) {
  await page.waitForFunction(() => window.__GRAPHYSX__?.query({ids:["ballz18-level-0"]})[0]?.physics?.collider.effective === "trimesh");
  const result = await page.evaluate(() => {
    const {api,world} = window.__GRAPHYSX_HOST__;
    api.pause(true);
    const player = "ballz18-player", rival = "ballz18-rival";
    const entity = id => api.query({ids:[id]})[0];
    const place = (id, position) => {
      if (world.applyHostPoses([{id,position,quaternion:[0,0,0,1]}]) !== 1) throw Error("Missing " + id);
    };
    const check = result => { if (!result.ok) throw Error(result.error); };
    const clock = [api.state().elapsedSeconds];
    for (let i=0; i<6; i++) {
      check(api.step(1/60));
      clock.push(api.state().elapsedSeconds);
    }
    const jump = position => {
      check(api.rules.reset());
      place(player,position);
      check(api.steer(player,{jump:1}));
      return entity(player).physics.linearVelocity[1];
    };
    const ground = jump([-3.84,.599,0]);
    const gap = jump([-3.84,.65,0]);
    const box = jump([-5.62,3.14,-6.23]);
    const marker = [];
    check(api.rules.reset());
    const point = api.exportDocument().entities.find(e=>e.id==="ballz18-raceline").path.points[0];
    for (const offset of [[0,3,0],[1.4,0,1.4],[1.2,0,0]]) {
      place(rival,point.map((x,i)=>x+offset[i]));
      check(api.step(.02));
      marker.push(entity(rival).steering.waypoints.index);
    }
    check(api.rules.reset());
    // The source profile restores the capsule as an Enemy1 participant in
    // TargetLooper. Keep BallAI away while the restored character enters.
    const ethan="ballz18-character", actor=entity(ethan);
    check(api.update(ethan,{transform:{position:point}}));
    place(rival,[0,2,0]);
    check(api.step(.02));
    const characterMarker=entity(rival).steering.waypoints.index;
    check(api.update(ethan,{transform:{position:actor.position,rotationDegrees:actor.rotationDegrees}}));
    check(api.rules.reset());
    return {clock,ground,gap,box,marker,characterMarker,characterMode:actor.physics.mode,characterShapes:actor.physics.collider.shapeCount};
  });
  const increments = result.clock.slice(1).map((time,i)=>Math.round(1000*(time-result.clock[i]))).sort((a,b)=>a-b);
  assert.deepEqual(increments,[0,20,20,20,20,20]);
  assert.equal(result.ground,5);
  assert.equal(result.gap,0);
  assert.equal(result.box,0);
  assert.deepEqual(result.marker,[0,0,1]);
  assert.equal(result.characterMarker,1);
  assert.equal(result.characterMode,"kinematic");assert.equal(result.characterShapes,1);
  receipts.push({label,...result});
}

try {
  const launch = new URL("?app=native-games&profile=unity-ballz18&intro=0",base).href;
  await open(launch);
  await page.locator("[data-ng-play]:enabled").click();
  await page.waitForFunction(()=>window.__GRAPHYSX__?.rules.status()?.elapsedSeconds > 0);
  await contacts("native");
  await page.goto(launch);
  await page.locator("[data-ng-play]:enabled").waitFor();
  await page.click("[data-ng-studio]");
  await enterCompleteStudio(page);
  const inspector=page.locator("[data-gx-game-rules]");
  await inspector.getByLabel("Champ de vision du jeu",{exact:true}).fill("56");
  await inspector.getByRole("button",{name:"Appliquer règles et caméra",exact:true}).click();
  await page.locator(".gx-ed-toolbar").getByRole("button",{name:"Mode simple",exact:true}).click();
  const scene = await sceneDocument(page);
  assert.equal(scene.rules.presentation.camera.fov,56);
  const name = "Level01 · contacts";
  await namedSave(page,name);
  const savedUrl = page.url(), stored = JSON.parse(await readStoredScene(page,name));
  assert.deepEqual(canonicalScene(stored),canonicalScene(scene));
  await context.close();
  await open(savedUrl);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(()=>window.__GRAPHYSX__?.exportDocument().id==="native-gameplay-unity-ballz18");
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(scene));
  await page.click("[data-studio-action=test]");
  await page.waitForFunction(()=>window.__GRAPHYSX_HOST__.mode==="play");
  await contacts("studio-cold");
  assert.equal(await page.evaluate(()=>window.__GRAPHYSX_HOST__.camera.fov),56);
  await page.screenshot({path:path.join(output,"ballz18-cold-contacts.png")});
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(output,"ballz18-contacts.json"),JSON.stringify({base,passed:true,receipts},null,2));
  console.log("PASS Level01 clock, Ground ray, trigger corners and height on both sides of a cold Studio reopen");
} catch (error) {
  if (page && !page.isClosed()) await page.screenshot({path:path.join(output,"ballz18-contacts-error.png")}).catch(()=>{});
  await fs.writeFile(path.join(output,"ballz18-contacts-error.json"),JSON.stringify({errors,receipts},null,2));
  throw error;
} finally { await context?.close(); }
