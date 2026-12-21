import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import {launchPersistentSmokeContext, applySmokeTimeout} from "./smoke-harness.mjs";
import {namedSave, sceneDocument, canonicalScene, selectStudioObject} from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4274/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/device-replay");
await fs.mkdir(output, {recursive:true});
const profile = await fs.mkdtemp(path.join(output,"replay-profile-"));
const errors = [], hardware = [], proof = {};
let context, page;
async function start() {
  context = await launchPersistentSmokeContext(profile,{viewport:{width:1440,height:960},reducedMotion:"reduce"});
  page = applySmokeTimeout(await context.newPage());
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { if (r.status() >= 400) errors.push(r.status()+" "+r.url()); });
  await page.exposeFunction("hardwareAccess", name => hardware.push(name));
  await page.addInitScript(() => {
    for (const name of ["serial","usb","hid"]) Object.defineProperty(navigator, name, {
      configurable:true, value:new Proxy({}, {get:(_,key)=>()=>window.hardwareAccess(name+"."+String(key))})
    });
  });
}
const state = () => page.evaluate(()=>JSON.parse(window.render_game_to_text()).application);
const wait = () => page.waitForFunction(()=>JSON.parse(window.render_game_to_text?.()??"{}").application?.ready);
const button = name => page.locator("[data-replay-"+name+"]:visible");
const click = name => button(name).click();
const status = () => button("status").textContent();
const shot = name => page.screenshot({path:path.join(output,"replay-"+name+".png")});
try {
  await start();
  await page.goto(new URL("?app=device-lab&intro=0",base).href);
  await wait();
  for (const key of ["serialcomm","arduinoctrl"]) {
    await page.click("[data-device-view="+key+"]");
    await page.waitForFunction(key=>{ const app=JSON.parse(window.render_game_to_text()).application; return app.ready && app.view===key; },key);
    await page.locator(".gx-replay:visible summary").click();
    await click("next");
    assert.equal((await state()).connected,false);
    await click("next");
    assert.equal((await state()).connected,true);
    await click("back");
    assert.equal((await state()).connected,false);
    if (key==="serialcomm") {
      const download=page.waitForEvent("download");
      await click("save");
      const file=path.join(output,"serialcomm.txt");
      await (await download).saveAs(file);
      await button("text").fill('RX "abcdefgh"');
      await click("run");
      assert.equal((await state()).connected,false);
      const chooser=page.waitForEvent("filechooser");
      await click("load");
      await (await chooser).setFiles(file);
      await page.waitForFunction(()=>document.querySelector("[data-replay-text]").value.includes("SONAR"));
      await click("run");
      assert.match(await status(),/13, 29, 20/);
      assert.match(await status(),/042cm-Ok/);
      assert.equal((await sceneDocument(page)).entities.find(e=>e.label==="Sphere").material.color,"#00ff00");
      proof.fileRoundTrip=true;
    } else {
      await page.setViewportSize({width:390,height:844});
      await click("next");
      await click("next");
      assert.equal((await state()).meArm.started,false);
      await click("next");
      assert.equal((await state()).meArm.started,true);
      await click("run");
      assert.equal((await state()).meArm.started,false);
      assert.match(await button("events").textContent(),/TX A[\s\S]*Error Catch[\s\S]*TX a/);
      assert.ok(await page.locator(".gx-device-panel").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    }
    proof[key]=await status();
    await button("status").scrollIntoViewIfNeeded();
    await shot(key);
  }
  await page.goto(new URL("?app=cubx&view=atmel&intro=0",base).href);
  await wait();
  await page.click('[data-atmel-view="panel"]');
  for (const [id,value] of Object.entries({"light-on":"23:59","light-off":"00:02","fan-on":"00:02","fan-off":"00:04"})) {
    const field=page.locator("[data-atmel-time="+id+"]");
    await field.fill(value);
    await field.press("Tab");
  }
  await page.click("[data-atmel-transfer]");
  await page.waitForURL(url=>url.searchParams.get("profile")==="atmel-rtc");
  await wait();
  assert.match(new URL(page.url()).hash,/^#cubx=/);
  const program=await button("text").inputValue();
  assert.match(program,/TX C0235900021\nTX C1000200041/);
  await button("text").fill(program.replace(/TX S\d{4}/,"TX S2358"));
  await click("run");
  assert.equal((await state()).rtc.clock,"2358");
  await page.locator("[data-rtc-agenda]").locator("..").locator("summary").click();
  proof.ports=[];
  for(const [time,expected] of [["23:59",0],["00:02",1],["00:04",3]]) {
    await page.locator("[data-rtc-agenda] button").filter({hasText:time}).click();
    const {portP1,clock}=(await state()).rtc;
    assert.equal(clock,time.replace(":",""));
    assert.equal(portP1,expected);
    proof.ports.push({clock,portP1});
  }
  await page.locator("[data-rtc-display]").scrollIntoViewIfNeeded();
  await shot("midnight");
  await page.setViewportSize({width:1440,height:960});
  const snapshot=await sceneDocument(page);
  await page.click("[data-device-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(snapshot));
  await selectStudioObject(page,"lab-io-1");
  const field=page.getByLabel("Nom de l’objet",{exact:true});
  await field.fill("Ventilateur");
  await field.press("Tab");
  const edited=await sceneDocument(page);
  assert.equal(edited.entities.find(e=>e.id==="lab-io-1").label,"Ventilateur");
  await namedSave(page,"CubX RTC");
  const url=page.url();
  await context.close();
  await start();
  await page.goto(url);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(id=>window.__GRAPHYSX__?.exportDocument()?.id===id,edited.id);
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(edited));
  assert.deepEqual(errors,[]);
  assert.deepEqual(hardware,[]);
  await fs.writeFile(path.join(output,"device-replay.json"),JSON.stringify({...proof,hardware,errors,studioRestart:true},null,2));
  console.log("PASS offline serial exchanges, CubX schedules, midnight alarm edges, Studio restart");
} finally { await context?.close(); }
