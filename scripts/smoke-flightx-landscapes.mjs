import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, enterCompleteStudio, sceneDocument, waitForStoredScene } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/flightx-landscapes");
await mkdir(artifacts, {recursive:true});
const profile = await mkdtemp(path.join(tmpdir(),"gx-flightx-landscapes-"));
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
const shot = name => page.screenshot({path:path.join(artifacts,"air-"+name+".png")});
const read = () => page.evaluate(()=>JSON.parse(window.render_game_to_text()).application);


const phase = value=>page.waitForFunction(value=>{
  const app=JSON.parse(window.render_game_to_text?.()||"{}").application;
  return app?.id==="flightx" && app.ready && app.phase===value;
},value);
// Aim with digital inputs at the actual live gate. No pose or rule writes.
async function fly(mode) {
  const result = await page.evaluate(() => {
    const api=window.__GRAPHYSX__, host=window.__GRAPHYSX_HOST__;
    const plane=host.world.getEntityObject("flight-plane"), passed=[], sample=[];
    let left=false,right=false,up=false,down=false;
    const keyboard=!!document.querySelector(".gx-flightx");
    const held=new Set();
    function key(code,down) {
      if(held.has(code)===down) return;
      if(down) held.add(code); else held.delete(code);
      window.dispatchEvent(new KeyboardEvent(down?"keydown":"keyup",{code}));
    }
    if(keyboard) key("KeyW",true);
    else api.pause(true);
    for (let i=0;i<800;i++) {
      const run=api.rules.status();
      if (run.phase!=="running") break;
      const id=run.nextCheckpointId ?? api.rules.get().finish.triggerId;
      const gate=host.world.getEntityObject(id);
      const {x,y,z}=plane.worldToLocal(gate.position.clone());
      if (passed.at(-1)!==id) {
        passed.push(id);
        sample.push(plane.position.toArray().map(n=>+n.toFixed(2)));
      }
      const roll=Math.abs(x)>3 || z>0 ? -Math.sign(x) : 0;
      const pitch=Math.abs(y)>2 ? -Math.sign(y) : 0;
      left ||= roll>0; right ||= roll<0; up ||= pitch<0; down ||= pitch>0;
      if(keyboard) {
        key("ArrowLeft",roll>0); key("ArrowRight",roll<0);
        key("ArrowUp",pitch<0); key("ArrowDown",pitch>0);
      } else if(!api.pilotLive("flight-plane",{thrust:1,roll,pitch}).ok) throw Error("Pilot failed");
      if(!api.step(.1).ok) throw Error("Flight step failed");
    }
    for(const code of held) key(code,false);
    return {keyboard,run:api.rules.status(),passed,sample,left,right,up,down,end:plane.position.toArray()};
  });
  assert.equal(result.run.phase,"complete",JSON.stringify(result));
  assert.equal(result.run.desynced,false);
  assert.equal(result.run.lap,1);
  assert.deepEqual(result.passed,Array.from({length:mode==="ridge"?13:10},(_,i)=>"flightx-gate-"+i));
  assert.ok(result.up && result.down && result.left && (mode==="ridge" || result.right));
  return result;
}

async function save(world) {
  const before=await sceneDocument(page);
  await page.click("[data-flightx-studio]");
  await enterCompleteStudio(page);
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(before));
  const toolbar=page.locator(".gx-ed-toolbar");
  await toolbar.getByRole("button",{name:"+ Box",exact:true}).click();
  const edited=await sceneDocument(page);
  assert.equal(edited.entities.length,before.entities.length+1);
  const title="Vol "+world;
  page.once("dialog",d=>d.accept(title));
  await toolbar.getByRole("button",{name:"Save",exact:true}).click();
  const stored=JSON.parse(await waitForStoredScene(page,title));
  assert.deepEqual(canonicalScene(stored),canonicalScene(edited));
  const download=page.waitForEvent("download");
  await toolbar.getByRole("button",{name:"Export",exact:true}).click();
  const file=path.join(artifacts,"air-"+world+".json");
  await (await download).saveAs(file);
  assert.deepEqual(canonicalScene(JSON.parse(await readFile(file,"utf8"))),canonicalScene(stored));
  await browser.close();
  await open();
  await page.goto(new URL("?host=editor&paused=1&localScene="+encodeURIComponent(title),base).href);
  await page.waitForFunction(name=>JSON.parse(window.render_game_to_text?.()||"{}").studio?.savedName===name,title);
  await page.waitForFunction(()=>window.__GRAPHYSX__.query({type:"model"}).every(m=>m.asset.status==="ready"));
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(stored));
  const run=await fly(world);
  saves.push({title,entities:stored.entities.length,exported:true,cold:true,run});
  console.log("PASS edited, exported and raced again after restart",title);
}


try {
  await open();
  for(const mode of ["ramps","ridge"]) {
    await page.goto(new URL("?app=flightx&intro=0",base).href);
    await phase("menu");
    await page.click("[data-flightx-mode="+mode+"]");
    assert.equal((await read()).best[mode],undefined);
    await shot(mode+"-choice");
    await page.click("[data-flightx-start]");
    await phase("flight");
    assert.equal((await read()).activeMode,mode);
    assert.equal(new URL(page.url()).searchParams.get("mode"),mode);
    const launch=await read();
    await page.keyboard.down("w");
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.player[2] <
      window.__GRAPHYSX__.rules.get().spawn.position[2]-8);
    await page.keyboard.up("w");
    await page.keyboard.press("p");
    assert.equal((await read()).paused,true);
    assert.match(await page.textContent("[data-flightx-next]"),/Alt\./);
    await shot(mode+"-approach");
    await page.click("[data-flightx-pause]");
    await page.click("[data-flightx-restart]");
    await phase("flight");
    assert.deepEqual((await read()).player,launch.player);
    const result=await fly(mode);
    await phase("complete");
    assert.ok(result.keyboard);
    const finish=await read();
    assert.equal(finish.best[mode],result.run.elapsedSeconds);
    assert.equal(finish.paused,true);
    assert.match(await page.textContent("#gx-flightx-result-title"),/arrivée/);
    runs.push({mode,...result});
    console.log("PASS",mode,finish.best[mode]);
    await shot(mode+"-finish");
    await page.click("[data-flightx-replay]");await phase("flight");
    assert.equal((await read()).rules.checkpointIndex,0);
    await page.click("[data-flightx-menu]");await phase("menu");
    await save(mode);
  }
  for (const world of ["ramps","ridge"]) {
    const previous=path.join(artifacts,"air-"+world+".json");
    const chooser=page.waitForEvent("filechooser");
    const action=page.locator("[data-studio-action=import]");
    if(!await action.isVisible()) await page.locator(".gx-studio-file summary").click();
    await action.click();
    await (await chooser).setFiles(previous);
    await page.waitForFunction(id=>window.__GRAPHYSX__.state().world.id===id,"flightx-course-"+world);
    assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(JSON.parse(await readFile(previous,"utf8"))));
  }

  await browser.close();await open(true);
  const touch=await page.context().newCDPSession(page);
  for(const {mode,run} of runs) {
    await page.goto(new URL("?app=flightx&intro=0&mode="+mode,base).href);
    await phase("menu");
    assert.equal((await read()).best[mode],run.elapsedSeconds);
    await shot(mode+"-mobile-menu");
    await page.locator("[data-flightx-start]").tap();await phase("flight");
    const start=await read();
    assert.equal(start.activeMode,mode);
    const points=[];
    for(const input of ["forward","up","left"]) {
      const box=await page.locator("[data-flightx-input="+input+"]").boundingBox();
      assert.ok(box && box.width>=44 && box.height>=44 && box.x>=0 && box.x+box.width<=390 && box.y+box.height<=844);
      points.push({x:box.x+box.width/2,y:box.y+box.height/2,id:points.length});
      await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:points});
    }
    await page.waitForFunction(()=> {
      const c=JSON.parse(window.render_game_to_text()).application.controls;
      return c.thrust===1 && c.roll===1 && c.pitch===-1;
    });
    await page.evaluate(()=>window.advanceTime(650));
    await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    const after=await read();
    assert.deepEqual(after.controls,{thrust:0,roll:0,pitch:0,airbrake:false});
    assert.ok(after.player[0]<start.player[0]-.5 && after.player[1]>start.player[1]+.5 && after.player[2]<start.player[2]-.5);
    await shot(mode+"-touch");
  }
  // Delayed garage data must not overwrite a Studio/API replacement,
  // even if the replacement reuses the current FlightX id.
  const manifest="**/assets/ports/impreza/manifest-v2.json";
  let resume;
  const hold=new Promise(resolve=>{ resume=resolve; });
  await page.route(manifest,async route=>{ await hold; await route.continue(); });
  await page.goto(new URL("?app=flightx&intro=0&mode=ramps",base).href);
  await phase("menu");
  const requested=page.waitForRequest(manifest);
  await page.click("[data-flightx-start]");
  await requested;
  await page.evaluate(()=>{
    const api=window.__GRAPHYSX__;
    const r=api.create({schema:"graphysx.agent-world/v2",id:api.state().world.id,label:"Foreign world",entities:[{id:"keep-box",type:"box"}]});
    if(!r.ok) throw Error(r.error);
  });
  resume();
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.phase==="foreign");
  assert.ok((await sceneDocument(page)).entities.some(e=>e.id==="keep-box"));
  assert.deepEqual(errors,[]);
  await writeFile(path.join(artifacts,"air-result.json"),JSON.stringify({base,runs,saves,reimport:true,touch:true,errors},null,2));
  console.log("PASS both imports, retained records and simultaneous three-axis touch");
} catch(error) {
  console.error(errors.slice(0,5));
  await shot("failure").catch(()=>{});throw error;
} finally {
  await browser?.close();
  await rm(profile,{recursive:true,force:true});
}
