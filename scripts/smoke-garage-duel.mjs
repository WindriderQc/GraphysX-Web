import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, enterCompleteStudio, sceneDocument, waitForStoredScene } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/garage-duel");
await mkdir(artifacts, {recursive:true});
const profile = await mkdtemp(path.join(tmpdir(),"gx-garage-duel-"));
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
const shot = name => page.screenshot({path:path.join(artifacts,"duel-"+name+".png")});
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
  const title="Duel "+world;
  page.once("dialog",d=>d.accept(title));
  await toolbar.getByRole("button",{name:"Save",exact:true}).click();
  const stored=JSON.parse(await waitForStoredScene(page,title));
  assert.deepEqual(canonicalScene(stored),canonicalScene(edited));
  const download=page.waitForEvent("download");
  await toolbar.getByRole("button",{name:"Export",exact:true}).click();
  const file=path.join(artifacts,"duel-"+world+".json");
  await (await download).saveAs(file);
  assert.deepEqual(canonicalScene(JSON.parse(await readFile(file,"utf8"))),canonicalScene(stored));
  await browser.close();
  await open();
  await page.goto(new URL("?host=editor&paused=1&localScene="+encodeURIComponent(title),base).href);
  await page.waitForFunction(name=>JSON.parse(window.render_game_to_text?.()||"{}").studio?.savedName===name,title);
  await page.waitForFunction(()=>window.__GRAPHYSX__.query({type:"model"}).every(m=>m.asset.status==="ready"));
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(stored));
  // A cold copy must still drive the other car without any Garage UI.
  await page.evaluate(()=>{
    const api=window.__GRAPHYSX__;
    api.steerLive("impreza-player",{thrust:.55,turn:0,brake:0});
    api.pause(false);
  });
  await page.waitForFunction(()=>window.__GRAPHYSX__.rules.standings().every(s=>s.run.checkpointIndex>0));
  const standings=await page.evaluate(()=>{
    window.__GRAPHYSX__.pause(true);
    return window.__GRAPHYSX__.rules.standings();
  });
  saves.push({title,entities:stored.entities.length,exported:true,cold:true,standings});
  console.log("PASS two cars through the first gate after Studio edit, export and restart",world);
}

async function race(world,drive) {
  const result=await page.evaluate(({world,drive})=>{
    const api=window.__GRAPHYSX__,host=window.__GRAPHYSX_HOST__;
    document.querySelector("[data-impreza-drive]").click();
    api.pause(true);
    window.advanceTime(1000);
    const seen={};
    // Both rigs are driven only by controls. The rival receives the normal
    // Garage controls through advanceTime, never a test-provided input.
    for(let i=0;i<700;i++){
      const racers=api.rules.standings();
      for(const {subjectId,run} of racers) {
        const list=seen[subjectId]??=[];
        if(list.at(-1)!==run.checkpointIndex)list.push(run.checkpointIndex);
      }
      if(racers.some(s=>s.run.phase==="complete"))break;
      if(drive){
        const car="impreza-player",run=api.rules.status();
        const obj=host.world.getEntityObject(car),{x,z}=obj.position,q=obj.quaternion;
        const speed=api.query({ids:[car]})[0].steering.vehicle.speed;
        const heading=Math.atan2(2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y));
        const a=Math.atan2(-(z+.965)/39.35,x/29.17)+.26;
        const gate=world==="oval" ? {x:29.17*Math.cos(a),z:-.965-39.35*Math.sin(a)}
          : host.world.getEntityObject("rally-gate-"+(run.checkpointIndex+1)).position;
        const turn=Math.max(-1,Math.min(1,-2.9*Math.sin(Math.atan2(x-gate.x,z-gate.z)-heading)));
        const limit=world==="oval" ? 9 : run.checkpointIndex===4 ? 18 : 9;
        api.steerLive(car,{turn,thrust:world==="ramps" || speed<limit ? 1 : 0,brake:0});
      }
      window.advanceTime(100);
    }
    return {standings:api.rules.standings(),seen};
  },{world,drive});
  const {standings,seen}=result;
  const winner=drive?"impreza-player":"garage-rival";
  const first=standings.find(s=>s.subjectId===winner).run;
  assert.equal(first.phase,"complete",JSON.stringify(result));
  assert.equal(first.desynced,false);
  assert.deepEqual(seen[winner],Array.from({length:first.checkpointCount+1},(_,i)=>i));
  const app=await read();
  assert.ok(app.paused);
  assert.match(app.notice, drive?/Victoire/:/Le rival gagne/);
  assert.equal(app.duel.best,drive?first.elapsedSeconds:null);
  runs.push({world,winner,...result});
  console.log("PASS",world,winner,first.elapsedSeconds);
}

try {
  await open();
  for(const world of ["ramps","oval","valley"]) {
    await page.goto(new URL("?app=impreza&world="+world,base).href);
    await ready();
    await page.click("[data-park-mode=duel]");await ready();
    assert.equal(new URL(page.url()).searchParams.get("mode"),"duel");
    assert.equal((await read()).duel.standings.length,2);
    await shot(world+"-menu");
    await race(world,false);
    await page.click("[data-impreza-reset]");await ready();
    assert.ok((await read()).duel.standings.every(s=>s.run.checkpointIndex===0));
    await page.keyboard.down("ArrowUp");
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.vehicle.speed>5);
    await page.keyboard.up("ArrowUp");
    await page.keyboard.press("p");
    assert.ok((await read()).paused);
    const rival=(await read()).duel.rival;
    await shot(world+"-drive");
    assert.deepEqual((await read()).duel.rival,rival);
    await page.click("[data-impreza-pause]");
    await page.click("[data-impreza-inspect]");
    await page.click("[data-impreza-world="+world+"]");await ready();
    await race(world,true);
    await page.click("[data-impreza-inspect]");
    await page.click("[data-park-mode=rally]");await ready();
    assert.equal((await read()).duel,null);
    assert.equal(((await read()).oval??(await read()).rally).best,null);
    await page.click("[data-park-mode=duel]");await ready();
    await save(world);
  }
  for (const world of ["ramps","oval","valley"]) {
    const previous=path.join(artifacts,"duel-"+world+".json");
    const chooser=page.waitForEvent("filechooser");
    const action=page.locator("[data-studio-action=import]");
    if(!await action.isVisible()) await page.locator(".gx-studio-file summary").click();
    await action.click();
    await (await chooser).setFiles(previous);
    await page.waitForFunction(id=>window.__GRAPHYSX__.state().world.id===id,"archive-impreza-duel-"+world);
    assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(JSON.parse(await readFile(previous,"utf8"))));
  }
  await browser.close();await open(true);
  const touch=await page.context().newCDPSession(page);
  for (const world of ["valley","ramps","oval"]) {
    await page.goto(new URL("?app=impreza&world="+world+"&vehicle=truck&mode=duel",base).href);
    await ready();
    assert.equal((await read()).duel.best,runs.find(r=>r.world===world && r.winner==="impreza-player").standings.find(s=>s.subjectId==="impreza-player").run.elapsedSeconds);
    await page.locator("[data-impreza-drive]").tap();
    // Like the solo oval, the car starts above the road. Measure the
    // touch burst from four-wheel contact instead of mid-drop.
    if (world==="oval") {
      await page.evaluate(()=>{
        const api=window.__GRAPHYSX__;
        api.pause(true);
        window.advanceTime(1600);
      });
      assert.equal((await read()).vehicle.wheels.filter(w=>w.contact).length,4);
      await page.evaluate(()=>window.__GRAPHYSX__.pause(false));
    }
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
  }
  assert.deepEqual(errors,[]);
  await writeFile(path.join(artifacts,"duel-result.json"),JSON.stringify({base,runs,saves,reimport:true,touch:true,errors},null,2));
  console.log("PASS all three imports, isolated records and 390px simultaneous touch");
} catch(error) {
  console.error(errors.slice(0,5));
  await shot("failure").catch(()=>{});throw error;
} finally {
  await browser?.close();
  await rm(profile,{recursive:true,force:true});
}
