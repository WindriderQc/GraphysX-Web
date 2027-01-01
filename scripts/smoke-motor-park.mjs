import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, enterCompleteStudio, sceneDocument, waitForStoredScene } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/motor-park");
await mkdir(artifacts, {recursive:true});
const profile = await mkdtemp(path.join(tmpdir(),"gx-motor-park-"));
const drives = [], errors = [], saves = [];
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
const shot = name => page.screenshot({path:path.join(artifacts,"park-"+name+".png")});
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
  await page.click("[data-impreza-inspect]");
  const before=await sceneDocument(page);
  await page.click("[data-impreza-studio]");
  await enterCompleteStudio(page);
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(before));
  const toolbar=page.locator(".gx-ed-toolbar");
  await toolbar.getByRole("button",{name:"+ Box",exact:true}).click();
  const edited=await sceneDocument(page);
  assert.equal(edited.entities.length,before.entities.length+1);
  const title="Garage "+world;
  page.once("dialog",d=>d.accept(title));
  await toolbar.getByRole("button",{name:"Save",exact:true}).click();
  const stored=JSON.parse(await waitForStoredScene(page,title));
  assert.deepEqual(canonicalScene(stored),canonicalScene(edited));
  const download=page.waitForEvent("download");
  await toolbar.getByRole("button",{name:"Export",exact:true}).click();
  const file=path.join(artifacts,"park-"+world+".json");
  await (await download).saveAs(file);
  assert.deepEqual(canonicalScene(JSON.parse(await readFile(file,"utf8"))),canonicalScene(stored));
  await browser.close();
  await open();
  await page.goto(new URL("?host=editor&paused=1&localScene="+encodeURIComponent(title),base).href);
  await page.waitForFunction(name=>JSON.parse(window.render_game_to_text?.()||"{}").studio?.savedName===name,title);
  await page.waitForFunction(()=>window.__GRAPHYSX__.query({type:"model"}).every(m=>m.asset.status==="ready"));
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(stored));
  const result=await page.evaluate(()=>{
    const api=window.__GRAPHYSX__, car=()=>api.query({ids:["impreza-player"]})[0];
    api.pause(true); api.step(1.6);
    const z=car().position[2], contacts=car().steering.vehicle.wheels.filter(w=>w.contact).length;
    api.steerLive("impreza-player",{thrust:1,turn:0,brake:0});api.step(1.6);
    return {contacts,meters:z-car().position[2]};
  });
  assert.equal(result.contacts,4);assert.ok(result.meters>4,JSON.stringify(result));
  await shot("cold-"+world);
  saves.push({title,entities:stored.entities.length,exported:true,cold:true,...result});
  console.log("PASS Studio edit, export, cold restore and drive",title,result);
}

try {
  await open();
  await page.goto(new URL("?app=impreza",base).href);
  await ready();
  assert.equal(await page.locator(".gx-racinx-link").isVisible(), false);
  for(const world of ["ramps","valley"]) {
    if (world==="valley") await page.goto(new URL("?app=impreza&world=valley&vehicle=jeep",base).href);
    else await page.click('[data-impreza-world="ramps"]');
    await ready();
    assert.equal((await read()).world,world);
    assert.equal(await page.locator(".gx-racinx-link").isVisible(), false);
    assert.equal((await read()).parkVehicle,world==="ramps"?"truck":"jeep");
    assert.equal(await page.evaluate(()=>window.__GRAPHYSX__.query({tag:"park-surface"}).length),world==="ramps"?6:1);
    for(const car of ["truck","jeep","primera","gt4"]) {
      await page.selectOption("[data-park-vehicle]",car);
      await ready();
      assert.equal(new URL(page.url()).searchParams.get("vehicle"),car);
      assert.equal((await read()).parkVehicle,car);
      await shot(world+"-"+car);
      await page.click("[data-impreza-drive]");
      assert.equal(await page.locator("[data-park-name]").innerText().then(s=>s.includes("IMPREZA")),false);
      const start=await settle();
      await page.evaluate(()=>window.__GRAPHYSX__.pause(false));
      await page.keyboard.down("ArrowUp");
      await page.evaluate(()=>{const api=window.__GRAPHYSX__;api.pause(true);api.step(4.1);});
      await page.keyboard.up("ArrowUp");
      const end=await read(), meters=start.player[2]-end.player[2];
      assert.ok(meters>24 && end.vehicle.speed>4,JSON.stringify({car,world,meters,speed:end.vehicle.speed}));
      assert.ok(world==="ramps" ? end.player[1]<-3 : end.player[1]>2,JSON.stringify(end.player));
      drives.push({world,car,meters,position:end.player,speed:end.vehicle.speed});
      if (car==="truck") await shot(world+"-drive");
      await page.click("[data-impreza-reset]");await ready();
      await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.mode==="drive");
      assert.ok(Math.abs((await read()).player[2]-start.player[2])<.5);
      if (car!=="gt4") await page.click("[data-impreza-inspect]");
    }
    console.log("PASS four vehicles on",world);
    await save(world);
  }
  const previous = path.join(artifacts,"park-ramps.json");
  const chooser = page.waitForEvent("filechooser");
  await page.locator(".gx-studio-file summary").click();
  await page.click("[data-studio-action=import]");
  await (await chooser).setFiles(previous);
  await page.waitForFunction(()=>window.__GRAPHYSX__.state().world.id==="archive-impreza-ramps");
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(JSON.parse(await readFile(previous,"utf8"))));
  console.log("PASS imported ramp composition from the valley Studio");
  await browser.close();await open(true);
  await page.goto(new URL("?app=impreza&world=ramps&vehicle=primera",base).href);
  await ready();await shot("phone");
  await page.locator("[data-impreza-drive]").tap();
  const start=await settle();
  await page.evaluate(()=>window.__GRAPHYSX__.pause(false));
  const touch=await page.context().newCDPSession(page);
  const box=await page.locator('[data-impreza-input="forward"]').boundingBox();
  await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.controls.thrust===1);
  await page.evaluate(()=>window.__GRAPHYSX__.step(1.5));
  await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
  await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.controls.thrust===0);
  assert.ok(start.player[2]-(await read()).player[2]>3);
  await shot("touch");
  await page.evaluate(()=>window.__GRAPHYSX__.create({
    schema:"graphysx.agent-world/v2", id:"archive-impreza-ramps", label:"Other scene", entities:[{type:"box",id:"kept"}],
  }));
  await page.waitForFunction(()=>document.querySelector("[data-park-vehicle]").disabled);
  await page.locator("[data-impreza-studio]").tap();
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual((await sceneDocument(page)).entities.map(e=>e.id),["kept"]);
  assert.deepEqual(errors,[]);
  await writeFile(path.join(artifacts,"motor-park-result.json"),JSON.stringify({base,drives,saves,reimport:true,touch:true,errors},null,2));
  console.log("PASS touch drive and release on a narrow screen");
} catch(error) {
  console.error(errors.slice(0,5));
  await shot("failure").catch(()=>{});throw error;
} finally {
  await browser?.close();
  await rm(profile,{recursive:true,force:true});
}
