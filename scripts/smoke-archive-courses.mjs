import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, enterCompleteStudio, sceneDocument, waitForStoredScene } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/archive-courses");
await mkdir(artifacts, {recursive:true});
const profile = await mkdtemp(path.join(tmpdir(),"gx-archive-courses-"));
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
const shot = name => page.screenshot({path:path.join(artifacts,"course-"+name+".png")});
const read = () => page.evaluate(()=>JSON.parse(window.render_game_to_text()).application);
const ready = async () => {
  await page.locator(".gx-impreza[data-ready=true]").waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
};
async function settle() {
  await page.evaluate(()=>{
    const api=window.__GRAPHYSX__;
    api.pause(true);
    if (!api.step(1.6).ok) throw Error("Could not settle the chassis");
  });
  const app=await read();
  assert.equal(app.vehicle.wheels.filter(w=>w.contact).length,4);
  return app;
}

async function save(world) {
  if (world==="oval") await page.click("[data-impreza-inspect]");
  const before=await sceneDocument(page);
  await page.click(world==="oval" ? "[data-impreza-studio]" : "[data-flightx-studio]");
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
  const file=path.join(artifacts,"course-"+world+".json");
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

// Drive the actual controllers toward the next stretch of roadway. No pose,
// trigger or rule writes. The flight uses one straight, then a constant turn.
async function complete(world) {
  const result=await page.evaluate(world=>{
    const api=window.__GRAPHYSX__, host=window.__GRAPHYSX_HOST__;
    api.pause(true);
    const seen=[], sample=[];
    const car="impreza-player";
    for(let i=0;i<650;i++) {
      const run=api.rules.status();
      if (run.phase==="complete") break;
      if (seen.at(-1)!==run.checkpointIndex) seen.push(run.checkpointIndex);
      if(world==="oval") {
        const obj=host.world.getEntityObject(car), {x,z}=obj.position, q=obj.quaternion;
        const a=Math.atan2(-(z+.965)/39.35,x/29.17)+.26;
        const dx=29.17*Math.cos(a)-x, dz=-.965-39.35*Math.sin(a)-z;
        const heading=Math.atan2(2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y));
        const speed=api.query({ids:[car]})[0].steering.vehicle.speed;
        const error=Math.atan2(-dx,-dz)-heading;
        const turn=Math.max(-1,Math.min(1,-2.9*Math.sin(error)));
        api.steerLive(car,{turn,thrust: speed<8 ? .75 : 0,brake:0});
        if(i%50===0) sample.push([x,z,speed,turn].map(n=>+n.toFixed(2)));
      } else api.pilotLive("flight-plane",{thrust:1,roll:i>=8 ? 1 : 0});
      if(!api.step(.1).ok) throw Error("Simulation failed");
    }
    return {run:api.rules.status(),seen,sample};
  },world);
  assert.equal(result.run.phase,"complete",JSON.stringify(result));
  assert.equal(result.run.desynced,false);
  assert.equal(result.run.lap,1);
  assert.deepEqual(result.seen,Array.from({length:result.run.checkpointCount+1},(_,i)=>i));
  assert.equal(result.run.checkpointCount,world==="oval"?9:13);
  return result;
}
const flight = phase => page.waitForFunction(phase=>{
  const app=JSON.parse(window.render_game_to_text?.()||"{}").application;
  return app?.id==="flightx" && app.ready && app.phase===phase;
},phase);

try {
  await open();
  await page.goto(new URL("?app=impreza",base).href);
  await ready(); await page.click("[data-impreza-world=oval]"); await ready();
  await shot("oval");
  await page.click("[data-impreza-overview]");await shot("overview");
  await page.click("[data-impreza-frame]");
  await page.click("[data-impreza-drive]");
  await settle();
  await page.evaluate(()=>window.__GRAPHYSX__.pause(false));
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.vehicle.speed>2);
  await page.keyboard.up("ArrowUp");
  await shot("lap");
  const oval=await complete("oval");runs.push(oval);
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.oval.best>0);
  await shot("finish");
  await page.click("[data-impreza-reset]");await ready();
  assert.equal((await read()).oval.run.checkpointIndex,0);
  console.log("PASS oval",oval.run.elapsedSeconds);
  await save("oval");
  await page.goto(new URL("?app=flightx",base).href);
  await flight("menu");await page.click("[data-flightx-mode=pipe]");
  await page.click("[data-flightx-start]");await flight("flight");await shot("pipe");
  await page.keyboard.down("w");
  await page.evaluate(()=>window.advanceTime(800));
  await page.keyboard.down("ArrowLeft");
  await page.evaluate(()=>window.advanceTime(16000));
  await page.keyboard.up("ArrowLeft");await page.keyboard.up("w");
  const pipe=await read();
  assert.equal(pipe.phase,"complete",JSON.stringify(pipe));
  assert.ok(pipe.best.pipe>0 && !pipe.rules.desynced);
  runs.push(pipe.rules);await shot("pipe-finish");
  console.log("PASS pipe",pipe.best.pipe);
  await page.click("[data-flightx-replay]");await flight("flight");
  assert.equal((await read()).rules.checkpointIndex,0);
  await save("pipe");
  for (const [world,id] of [["oval","archive-impreza-oval"],["pipe","flightx-course-pipe"]]) {
    const previous=path.join(artifacts,"course-"+world+".json");
    const chooser=page.waitForEvent("filechooser");
    const action=page.locator("[data-studio-action=import]");
    if(!await action.isVisible()) await page.locator(".gx-studio-file summary").click();
    await action.click();
    await (await chooser).setFiles(previous);
    await page.waitForFunction(id=>window.__GRAPHYSX__.state().world.id===id,id);
    assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(JSON.parse(await readFile(previous,"utf8"))));
  }
  await browser.close();await open(true);
  const touch=await page.context().newCDPSession(page);
  for (const app of ["impreza","flightx"]) {
    const car=app==="impreza";
    await page.goto(new URL(car ? "?app=impreza&world=oval" : "?app=flightx&mode=pipe",base).href);
    if(car) await ready(); else await flight("menu");
    const state=await read();
    assert.ok(car ? state.oval.best>0 : state.best.pipe>0);
    await page.locator(car ? "[data-impreza-drive]" : "[data-flightx-start]").tap();
    if(car) { await settle();await page.evaluate(()=>window.__GRAPHYSX__.pause(false)); }
    else await flight("flight");
    const start=await read();
    const points=[];
    for(const input of ["forward","left"]) {
      const button=page.locator("[data-"+app+"-input="+input+"]");
      const box=await button.boundingBox();
      assert.ok(box && box.x>=0 && box.x+box.width<=390 && box.y+box.height<=844);
      points.push({x:box.x+box.width/2,y:box.y+box.height/2,id:points.length});
      await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:points});
    }
    await page.waitForFunction(()=> {
      const c=JSON.parse(window.render_game_to_text()).application.controls;
      return c.thrust===1 && (c.turn===-1 || c.roll===1);
    });
    await page.evaluate(()=>window.__GRAPHYSX__.step(.8));
    await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.controls.thrust===0);
    assert.ok((await read()).player[2]<start.player[2]-.5);
    await page.waitForTimeout(450);
    await shot(app+"-touch");
  }
  assert.deepEqual(errors,[]);
  await writeFile(path.join(artifacts,"courses-result.json"),JSON.stringify({base,runs,saves,reimport:true,touch:true,errors},null,2));
  console.log("PASS both imports, records and 390px simultaneous touch");
} catch(error) {
  console.error(errors.slice(0,5));
  await shot("failure").catch(()=>{});throw error;
} finally {
  await browser?.close();
  await rm(profile,{recursive:true,force:true});
}
