import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, enterCompleteStudio, sceneDocument, waitForStoredScene } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/octagon-hunts");
await mkdir(artifacts, {recursive:true});
const profile = await mkdtemp(path.join(tmpdir(),"gx-octagon-hunts-"));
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
const shot = name => page.screenshot({path:path.join(artifacts,"octagon-"+name+".png")});
const read = () => page.evaluate(()=>JSON.parse(window.render_game_to_text()).application);

const ready = () => page.waitForFunction(()=>JSON.parse(window.render_game_to_text?.() || "{}").application?.ready);
const suspend = value => page.evaluate(v=>window.__GRAPHYSX_HOST__.setFramesSuspended(v),value);
// Aim at the nearest living infected through the normal steering and fire
// controls. Never write a pose, tag, velocity, rule or score.
async function fight() {
  const result = await page.evaluate(() => {
    const api = window.__GRAPHYSX__, id = "zombiekiller-player";
    const fire = document.querySelector("[data-zk-fire]") ?? document.querySelector("[data-gx-hunt-fire]");
    const samples = [];
    for (let i = 0; i < 450 && api.rules.status().phase === "running"; i++) {
      const [x,,z] = api.query({ids:[id]})[0].position;
      const targets = api.query({tag:"hunt-actor"}).filter(a=>a.tags.includes("hunt-zombie") && !a.tags.includes("hunt-defeated"));
      const distance = a=>Math.hypot(x-a.position[0],z-a.position[2]);
      const target = targets.sort((a,b)=>distance(a)-distance(b))[0];
      if (!target) break;
      let [tx,,tz] = target.position;
      // Steer around the octagon's central column if it blocks the line.
      const dx=tx-x, dz=tz-z, length=Math.hypot(dx,dz);
      const t=Math.min(1,Math.max(0,-(x*dx+z*dz)/(length*length)));
      if (Math.hypot(x+t*dx,z+t*dz)<2.5) {
        const side=x*dz-z*dx>=0?1:-1;
        tx=side*dz/length*4; tz=-side*dx/length*4;
      }
      const headingDegrees=Math.atan2(tx-x,z-tz)*180/Math.PI;
      if (!api.steerLive(id,{headingDegrees,thrust:1,turn:0}).ok) throw Error("No steering");
      fire.click();
      if (!api.step(.2).ok) throw Error("Could not advance");
      if(i%25===0) samples.push([x,z,target.id,...target.position,targets.length]);
    }
    return {run:api.rules.status(),samples};
  });
  assert.equal(result.run.phase,"complete",JSON.stringify(result));
  assert.equal(result.run.desynced,false);
  assert.equal(result.run.hunt.zombies,0);
  return result;
}

async function save(world) {
  await page.click("[data-zk-studio]");
  await enterCompleteStudio(page);
  const before=await sceneDocument(page);
  const toolbar=page.locator(".gx-ed-toolbar");
  await toolbar.getByRole("button",{name:"+ Box",exact:true}).click();
  const edited=await sceneDocument(page);
  assert.equal(edited.entities.length,before.entities.length+1);
  const title="Chasse "+world;
  page.once("dialog",d=>d.accept(title));
  await toolbar.getByRole("button",{name:"Save",exact:true}).click();
  const stored=JSON.parse(await waitForStoredScene(page,title));
  assert.deepEqual(canonicalScene(stored),canonicalScene(edited));
  const download=page.waitForEvent("download");
  await toolbar.getByRole("button",{name:"Export",exact:true}).click();
  const file=path.join(artifacts,"octagon-"+world+".json");
  await (await download).saveAs(file);
  assert.deepEqual(canonicalScene(JSON.parse(await readFile(file,"utf8"))),canonicalScene(stored));
  await browser.close();
  await open();
  await page.goto(new URL("?host=editor&paused=1&localScene="+encodeURIComponent(title),base).href);
  await page.waitForFunction(name=>JSON.parse(window.render_game_to_text?.()||"{}").studio?.savedName===name,title);
  await page.waitForFunction(()=>window.__GRAPHYSX__.query({type:"model"}).every(m=>m.asset.status==="ready"));
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(stored));
  await page.click("[data-studio-action=test]");
  await page.locator("[data-gx-hunt-fire]").waitFor();
  await suspend(true);
  const run=await fight();
  await suspend(false);
  await page.locator(".gx-bz-win-actions").waitFor();
  await shot(world+"-studio-finish");
  await page.click(".gx-bz-win-actions .gx-bz-win-btn:not(.gx-bz-win-again)");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  saves.push({title,entities:stored.entities.length,exported:true,cold:true,run});
  console.log("PASS edited, exported and finished again after restart",title);
}


try {
  await open();
  for(const [map,humans,zombies] of [["breach",10,6],["siege",14,12]]) {
    await page.goto(new URL("?app=zombiekiller&intro=0",base).href);
    await ready();
    assert.equal((await read()).map,"classic");
    await page.click("[data-zk-map="+map+"]");
    await ready();
    const menu=await read();
    assert.equal(menu.map,map);
    assert.equal(menu.best,null);
    assert.equal(new URL(page.url()).searchParams.get("hunt"),map);
    assert.equal(menu.run.hunt.humans,humans);
    assert.equal(menu.run.hunt.zombies,zombies);
    assert.equal(await page.evaluate(()=>window.__GRAPHYSX__.query({ids:["zk-octagon"]})[0].physics.collider.effective),"trimesh");
    await shot(map+"-menu");
    await suspend(true);
    await page.click("[data-zk-start]");
    await page.keyboard.down("ArrowUp");
    await page.evaluate(()=>window.advanceTime(800));
    await page.keyboard.up("ArrowUp");
    const player=(await read()).player;
    assert.ok(player.position[2]<menu.player.position[2]-.5);
    assert.ok(Math.abs(player.position[1]-1.04)<.1,"cage on the original Unity floor");
    await page.keyboard.press("b");
    assert.ok(await page.evaluate(()=>window.__GRAPHYSX__.query({tag:"hunt-projectile"}).length));
    await page.keyboard.press("p");
    assert.ok((await read()).paused);
    await page.click("[data-zk-restart]");
    const result=await fight();
    await suspend(false);
    await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.best);
    const finish=await read();
    assert.deepEqual(finish.best,{saved:result.run.hunt.humans,seconds:result.run.elapsedSeconds});
    assert.equal(finish.paused,true);
    assert.match(await page.textContent("[data-zk-result]"),/Arène libérée.*Record/);
    await shot(map+"-finish");
    runs.push({map,...result});
    console.log("PASS",map,finish.best);
    await page.click("[data-zk-restart]");
    assert.deepEqual((await read()).run.hunt,menu.run.hunt);
    await page.click("[data-zk-menu]");
    await ready();
    assert.equal((await read()).phase,"menu");
    await save(map);
  }
  // Compare the imported document before the simulation can steer the actors.
  for (const world of ["breach","siege"]) {
    const other="Chasse "+(world==="breach" ? "siege" : "breach");
    await page.goto(new URL("?host=editor&paused=1&localScene="+encodeURIComponent(other),base).href);
    await page.waitForFunction(name=>JSON.parse(window.render_game_to_text?.()||"{}").studio?.savedName===name,other);
    assert.ok(await page.evaluate(()=>window.__GRAPHYSX__.state().paused));
    const previous=path.join(artifacts,"octagon-"+world+".json");
    const chooser=page.waitForEvent("filechooser");
    const action=page.locator("[data-studio-action=import]");
    if(!await action.isVisible()) await page.locator(".gx-studio-file summary").click();
    await action.click();
    await (await chooser).setFiles(previous);
    await page.waitForFunction(id=>window.__GRAPHYSX__.state().world.id===id,"archive-zombiekiller-"+world);
    assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(JSON.parse(await readFile(previous,"utf8"))));
    console.log("PASS reimport",world);
  }

  await browser.close();await open(true);
  for(const {map,run} of runs) {
    await page.goto(new URL("?app=zombiekiller&intro=0&hunt="+map,base).href);
    await ready();
    assert.deepEqual((await read()).best,{saved:run.hunt.humans,seconds:run.elapsedSeconds});
    await page.locator("[data-zk-start]").tap();
    await page.locator("[data-zk-fire]").tap();
    const pad=await page.locator("[data-zk-dir=left]").boundingBox();
    const touch=await browser.newCDPSession(page);
    await touch.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:pad.x+pad.width/2,y:pad.y+pad.height/2}]});
    assert.equal((await read()).player.steering.thrust,1);
    await page.evaluate(()=>window.advanceTime(500));
    await touch.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    assert.equal((await read()).player.steering.thrust,0);
    assert.ok((await read()).player.position[0]<-.2);
    await shot(map+"-touch");
    await page.locator("[data-zk-menu]").tap();await ready();
    await page.locator("[data-zk-map=classic]").tap();await ready();
    assert.equal((await read()).map,"classic");
    assert.equal((await read()).best,null);
  }
  assert.deepEqual(errors,[]);
  await writeFile(path.join(artifacts,"octagon-result.json"),JSON.stringify({base,runs,saves,reimport:true,touch:true,errors},null,2));
  console.log("PASS both imports, isolated records and 390px touch");
} catch(error) {
  console.error(errors.slice(0,5));
  await shot("failure").catch(()=>{});throw error;
} finally {
  await browser?.close();
  await rm(profile,{recursive:true,force:true});
}
