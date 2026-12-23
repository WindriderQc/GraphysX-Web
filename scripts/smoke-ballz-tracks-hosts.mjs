import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchSmokeBrowser } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, namedSave, readStoredScene, sceneDocument, selectStudioObject } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4210/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/ballz-tracks-hosts");
await fs.mkdir(output,{recursive:true});
const browser = await launchSmokeBrowser(), errors = [], receipts = [];
const profiles = [
  { track: "slide1a-legacy-active", world: "archive-slide1a-host", count: 2, focus: "legacy-host-ball", title: "Slide 1A original", last: [990,1,-990] },
  { track: "ballz-track1", world: "archive-racinx-ballz-host", count: 103, focus: "legacy-host-shell", title: "RacinX original", last: [990,-397,-990] },
  { track: "ballz-track1", world: "archive-racinx-ballz-physics", count: 103, focus: "legacy-host-shell", title: "RacinX physique", last: [990,-397,-990], physical: true },
];
let active;
async function ready(page, profile) {
  await page.waitForFunction(p => {
    const api = window.__GRAPHYSX__, models = api?.query({ type: "model" }) ?? [];
    return api?.state()?.world.id === p.world && models.length === p.count && models.every(m => m.asset?.status === "ready");
  },profile);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
}
try {
  for (const profile of profiles) {
    const context = await browser.newContext({viewport:{width:1440,height:960},reducedMotion:"reduce"});
    const page = active = applySmokeTimeout(await context.newPage());
    page.on("pageerror",error=>errors.push(error.message));
    page.on("console",message=>{if(message.type()==="error")errors.push(message.text());});
    page.on("response",response=>{if(response.status()>=400)errors.push(`${response.status()} ${response.url()}`);});
    await page.goto(new URL(`?app=tracks&track=${profile.track}&intro=0`,base).href);
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text?.()??"{}").application?.ready);
    await page.click(profile.physical ? "[data-tracks-physics]" : "[data-tracks-host]");
    await ready(page, profile);
    if(profile.physical) await page.waitForFunction(()=>window.__GRAPHYSX__.query({type:"model"}).every(m=>m.physics?.collider.effective==="convex-hull"));
    const geometry = await page.evaluate(p=>{
      const api=window.__GRAPHYSX__,host=window.__GRAPHYSX_HOST__,doc=api.exportDocument();
      const stage=doc.entities.find(e=>e.id==="legacy-host-native-stage");
      const last=host.world.getEntityObject("legacy-host-ring-100");
      const world=last.getWorldPosition(host.camera.position.clone()).toArray();
      const expected=p.physical?p.last:p.last.map((value,axis)=>stage.transform.position[axis]+value*stage.transform.scale[axis]);
      const shell=api.query({ids:["legacy-host-shell"]})[0],ctrl=doc.entities.find(entity=>entity.id==="legacy-host-control");
      const material=shell?.materialSlots?.[0];
      return {world,expected,markers:api.query({tag:"legacy-host-ring"}).length,scale:stage?.transform.scale[0]??1,shell:material?{opacity:material.opacity,transparent:material.transparent}:null,control:ctrl?.transform.scale};
    },profile);
    assert.equal(geometry.markers,100);assert.ok(Math.hypot(...geometry.world.map((value,axis)=>value-geometry.expected[axis]))<.001);
    if(profile.track==="ballz-track1"){assert.deepEqual(geometry.shell,{opacity:.5,transparent:true});assert.deepEqual(geometry.control,[.8,.8,.8]);}
    await drawStudio(page);await page.screenshot({path:path.join(output,profile.world+"-overview.png")});
    let simulation;
    if(profile.physical){
      await page.locator(".gx-archive-workbench--racinx").waitFor();
      await page.click('[data-archive-action="racinx-follow"]');
      await page.waitForFunction(()=>{
        const host=window.__GRAPHYSX_HOST__,object=host.world.getEntityObject("legacy-host-shell"),center=object.getWorldPosition(host.camera.position.clone());
        const delta=host.camera.position.clone().sub(center);
        return host.camera.fov===45&&host.orbitTarget.distanceTo(center)<.001&&Math.hypot(delta.x-25,delta.y-100,delta.z+30)<.001;
      });
      const sample=()=>page.evaluate(()=>{
        const {world,api}=window.__GRAPHYSX_HOST__;
        const position=id=>world.getEntityObject(id).position.toArray();
        return {shell:position("legacy-host-shell"),control:position("legacy-host-control"),track:position("legacy-host-track"),
          elapsed:world.getClock().elapsedSeconds,physics:api.query({type:"model"}).reduce((counts,m)=>{counts[m.physics.mode]=(counts[m.physics.mode]??0)+1;return counts;},{})};
      });
      const before=await sample();
      assert.deepEqual(before.shell,[-20,310,-225]);assert.deepEqual(before.control,before.shell);
      assert.deepEqual(before.physics,{static:101,dynamic:2});
      await page.getByRole("button",{name:"Simuler",exact:true}).click();
      await page.waitForFunction(start=>window.__GRAPHYSX_HOST__.world.getClock().elapsedSeconds>=start+.35,before.elapsed);
      await page.getByRole("button",{name:"Mettre en pause",exact:true}).click();
      const after=await sample();
      assert.ok(Math.hypot(...after.shell.map((value,axis)=>value-before.shell[axis]))>.01);
      assert.ok(Math.hypot(...after.control.map((value,axis)=>value-after.shell[axis]))>.01);
      assert.deepEqual(after.track,before.track);
      await page.waitForFunction(()=>{
        const host=window.__GRAPHYSX_HOST__,ball=host.world.getEntityObject("legacy-host-shell");
        return host.orbitTarget.distanceTo(ball.position)<.05;
      });
      await drawStudio(page);await page.screenshot({path:path.join(output,"racinx-native-chase.png")});
      await page.click('[data-archive-action="racinx-follow"]');
      simulation={before,after};
    }
    await selectStudioObject(page,profile.focus);await page.getByRole("button",{name:"Cadrer l’objet",exact:true}).click();
    await page.waitForFunction(id=>{
      const host=window.__GRAPHYSX_HOST__,object=host.world.getEntityObject(id),point=object.getWorldPosition(host.camera.position.clone()).project(host.camera);
      return Math.abs(point.x)<1&&Math.abs(point.y)<1&&document.elementFromPoint((point.x+1)*innerWidth/2,(1-point.y)*innerHeight/2)?.tagName==="CANVAS";
    },profile.focus);
    await drawStudio(page);await page.screenshot({path:path.join(output,profile.world+"-ball.png")});
    const expected=await sceneDocument(page);
    await namedSave(page,profile.title);
    const raw=await readStoredScene(page,profile.title);
    assert.deepEqual(canonicalScene(JSON.parse(raw)),canonicalScene(expected));
    await page.reload();await ready(page,profile);
    assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(expected));
    if(profile.physical){
      await page.locator(".gx-archive-workbench--racinx").waitFor();
      await page.waitForFunction(()=>window.__GRAPHYSX__.query({type:"model"}).every(m=>m.physics?.collider.effective==="convex-hull"));
      assert.equal(await page.evaluate(()=>window.__GRAPHYSX__.query({type:"model"}).filter(m=>m.physics.mode==="dynamic").length),2);
    }
    receipts.push({scene:profile.world,geometry,simulation,savedCharacters:raw.length,coldReopen:true});
    await context.close();
  }
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(output,"ballz-tracks-hosts.json"),JSON.stringify({passed:true,receipts,errors},null,2));
  console.log("PASS distinct Slide1A and RacinX source assemblies, original model poses, ring field, shell and named Studio saves");
}catch(error){
  if(active&&!active.isClosed())await active.screenshot({path:path.join(output,"failure.png")}).catch(()=>{});
  await fs.writeFile(path.join(output,"failure.json"),JSON.stringify({error:error.message,receipts,errors},null,2));throw error;
}finally{await browser.close();}
