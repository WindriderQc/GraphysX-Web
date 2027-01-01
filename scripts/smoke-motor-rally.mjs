import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, enterCompleteStudio, sceneDocument, waitForStoredScene } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/motor-rally");
await mkdir(artifacts, {recursive:true});
const profile = await mkdtemp(path.join(tmpdir(),"gx-motor-rally-"));
const runs = [], errors = [], saves = [];
let browser, page;

async function open(mobile=false) {
  browser = await launchPersistentSmokeContext(profile, {
    viewport:mobile ? {width:390,height:844} : {width:1440,height:960},
    hasTouch:mobile, isMobile:mobile, reducedMotion:"reduce",
  });
  page = applySmokeTimeout(await browser.newPage());
  page.on("pageerror", error=>errors.push(error.message));
  page.on("console", m=>{ if (m.type()==="error") errors.push(m.text()); });
  page.on("requestfailed", r=>{ if (r.failure()?.errorText!=="net::ERR_ABORTED") errors.push(r.url()+" "+r.failure()?.errorText); });
  page.on("response", r=>{ if (r.status()>=400) errors.push(r.url()+" "+r.status()); });
}
const shot = name => page.screenshot({path:path.join(artifacts,"rally-"+name+".png")});
const read = () => page.evaluate(()=>JSON.parse(window.render_game_to_text()).application);
const ready = async () => {
  await page.locator(".gx-impreza[data-ready=true]").waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
};
async function save(world) {
  const before=await sceneDocument(page);
  await page.click("[data-impreza-studio]");
  await enterCompleteStudio(page);
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(before));
  const toolbar=page.locator(".gx-ed-toolbar");
  await toolbar.getByRole("button",{name:"+ Box",exact:true}).click();
  const edited=await sceneDocument(page);
  assert.equal(edited.entities.length,before.entities.length+1);
  const title="Circuit "+world;
  page.once("dialog",d=>d.accept(title));
  await toolbar.getByRole("button",{name:"Save",exact:true}).click();
  const stored=JSON.parse(await waitForStoredScene(page,title));
  assert.deepEqual(canonicalScene(stored),canonicalScene(edited));
  const download=page.waitForEvent("download");
  await toolbar.getByRole("button",{name:"Export",exact:true}).click();
  const file=path.join(artifacts,"rally-"+world+".json");
  await (await download).saveAs(file);
  assert.deepEqual(canonicalScene(JSON.parse(await readFile(file,"utf8"))),canonicalScene(stored));
  await browser.close();
  await open();
  await page.goto(new URL("?host=editor&paused=1&localScene="+encodeURIComponent(title),base).href);
  await page.waitForFunction(name=>JSON.parse(window.render_game_to_text?.()||"{}").studio?.savedName===name,title);
  await page.waitForFunction(()=>window.__GRAPHYSX__.query({type:"model"}).every(m=>m.asset.status==="ready"));
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(stored));
  const run=await complete(world);
  saves.push({title,entities:stored.entities.length,exported:true,cold:true,run});
  console.log("PASS edited, exported and raced again after restart",title);
}

// Use the actual rig and terrain. Only send control inputs and advance time.
async function complete(world) {
  const result=await page.evaluate(world=>{
    const api=window.__GRAPHYSX__, host=window.__GRAPHYSX_HOST__;
    // Start and pause in one task so the stepped runs have the same
    // suspension state regardless of the browser frame rate.
    document.querySelector(".gx-impreza[data-mode=inspect] [data-impreza-drive]")?.click();
    api.pause(true);
    if (!api.step(1).ok) throw Error("Could not settle the chassis");
    const seen=[], sample=[], car="impreza-player";
    let airborne=false;
    for(let i=0;i<850;i++) {
      const run=api.rules.status();
      if (run.phase==="complete") break;
      const obj=host.world.getEntityObject(car), {x,y,z}=obj.position, q=obj.quaternion;
      const rig=api.query({ids:[car]})[0].steering.vehicle;
      if(world==="ramps" && z < -152 && !rig.wheels.some(w=>w.contact)) airborne=true;
      const gate=host.world.getEntityObject("rally-gate-"+(run.checkpointIndex+1)).position;
      const heading=Math.atan2(2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y));
      const error=Math.atan2(x-gate.x,z-gate.z)-heading;
      const turn=Math.max(-1,Math.min(1,-2.9*Math.sin(error)));
      const thrust=world==="ramps" || rig.speed<(run.checkpointIndex===4 ? 18 : 9) ? 1 : 0;
      api.steerLive(car,{turn,thrust,brake:0});
      if (seen.at(-1)!==run.checkpointIndex) {
        seen.push(run.checkpointIndex);
        sample.push([x,y,z,rig.speed].map(n=>+n.toFixed(2)));
      }
      if(!api.step(.1).ok) throw Error("Simulation failed");
    }
    return {run:api.rules.status(),seen,sample,airborne,end:api.query({ids:[car]})[0].position};
  },world);
  assert.equal(result.run.phase,"complete",JSON.stringify(result));
  assert.equal(result.run.desynced,false);
  assert.equal(result.run.lap,1);
  assert.deepEqual(result.seen,Array.from({length:result.run.checkpointCount+1},(_,i)=>i));
  assert.equal(result.run.checkpointCount,world==="ramps"?5:10);
  if(world==="ramps") assert.ok(result.airborne);
  return result;
}

try {
  await open();
  for(const world of ["valley","ramps"]) {
    await page.goto(new URL("?app=impreza",base).href);
    await ready();
    await page.click("[data-impreza-world="+world+"]"); await ready();
    assert.equal((await read()).rally,null);
    await page.click("[data-park-mode=rally]");await ready();
    assert.equal(new URL(page.url()).searchParams.get("mode"),"rally");
    await shot(world+"-menu");
    for(const car of ["truck","gt4","jeep","primera"]) {
      await page.selectOption("[data-park-vehicle]",car);await ready();
      const app=await read();
      assert.equal(app.parkVehicle,car);
      assert.equal(app.rally.best,null);
      if(car==="truck") {
        await page.click("[data-impreza-drive]");
        await page.keyboard.down("ArrowUp");
        await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.vehicle.speed>4);
        await page.keyboard.up("ArrowUp");
        await page.keyboard.press("p");
        assert.equal((await read()).paused,true);
        assert.match(await page.textContent("[data-impreza-drive-status]"),/Pause · Porte .* m/);
        await shot(world+"-drive");
        await page.click("[data-impreza-pause]");
        await page.click("[data-impreza-inspect]");
        await page.click("[data-impreza-world="+world+"]");await ready();
      }
      const result=await complete(world);
      await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.rally.best>0);
      const finish=await read();
      assert.equal(finish.rally.best,result.run.elapsedSeconds);
      assert.ok(finish.paused);
      assert.match(await page.textContent("[data-impreza-drive-status]"),/Arrivée.*Record/);
      runs.push({world,car,...result});
      console.log("PASS",world,car,result.run.elapsedSeconds);
      if(car==="primera") {
        await page.waitForTimeout(650);
        await shot(world+"-finish");
      }
      await page.click("[data-impreza-reset]");await ready();
      const reset=await read();
      assert.equal(reset.rally.run.checkpointIndex,0);
      assert.equal(reset.rally.best,finish.rally.best);
      await page.click("[data-impreza-inspect]");
    }
    // Open the unstarted route, before steering telemetry follows the live chassis.
    await page.click("[data-impreza-world="+world+"]");await ready();
    await save(world);
  }
  for (const world of ["valley","ramps"]) {
    const previous=path.join(artifacts,"rally-"+world+".json");
    const chooser=page.waitForEvent("filechooser");
    const action=page.locator("[data-studio-action=import]");
    if(!await action.isVisible()) await page.locator(".gx-studio-file summary").click();
    await action.click();
    await (await chooser).setFiles(previous);
    await page.waitForFunction(id=>window.__GRAPHYSX__.state().world.id===id,"archive-impreza-"+world+"-rally-primera");
    assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(JSON.parse(await readFile(previous,"utf8"))));
  }
  await browser.close();await open(true);
  const touch=await page.context().newCDPSession(page);
  for (const world of ["valley","ramps"]) {
    await page.goto(new URL("?app=impreza&world="+world+"&vehicle=truck&mode=rally",base).href);
    await ready();
    assert.equal((await read()).rally.best,runs.find(r=>r.world===world && r.car==="truck").run.elapsedSeconds);
    await page.locator("[data-impreza-drive]").tap();
    const start=await read();
    const points=[];
    for(const input of ["forward","left"]) {
      const box=await page.locator("[data-impreza-input="+input+"]").boundingBox();
      assert.ok(box && box.x>=0 && box.x+box.width<=390 && box.y+box.height<=844);
      points.push({x:box.x+box.width/2,y:box.y+box.height/2,id:points.length});
      await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:points});
    }
    await page.waitForFunction(()=> {
      const c=JSON.parse(window.render_game_to_text()).application.controls;
      return c.thrust===1 && c.turn===-1;
    });
    await page.evaluate(()=>window.__GRAPHYSX__.step(.8));
    await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.controls.thrust===0);
    assert.ok((await read()).player[2]<start.player[2]-.5);
    await page.waitForTimeout(450);
    await shot(world+"-touch");
    await page.click("[data-impreza-inspect]");
    await page.click("[data-park-mode=free]");await ready();
    assert.equal((await read()).rally,null);
    assert.equal((await sceneDocument(page)).rules,undefined);
  }
  assert.deepEqual(errors,[]);
  await writeFile(path.join(artifacts,"rally-result.json"),JSON.stringify({base,runs,saves,reimport:true,touch:true,errors},null,2));
  console.log("PASS both imports, isolated records and 390px simultaneous touch");
} catch(error) {
  console.error(errors.slice(0,5));
  await shot("failure").catch(()=>{});throw error;
} finally {
  await browser?.close();
  await rm(profile,{recursive:true,force:true});
}
