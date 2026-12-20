import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchSmokeBrowser } from "./smoke-harness.mjs";
import { canonicalScene, sceneDocument, namedSave } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const dir = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/cubx-workshop");
await mkdir(dir,{recursive:true});
const source = JSON.parse(await readFile(new URL("../public/assets/ports/archive-cubx-atmel.json",import.meta.url)));
const actors = [...Object.values(source.actors),...Object.values(source.studies)];
const browser = await launchSmokeBrowser(), checks = [], errors = [];
const state = p => p.evaluate(() => JSON.parse(window.render_game_to_text()).application);
const ready = p => p.waitForFunction(() => {
  const s = JSON.parse(window.render_game_to_text?.() || "{}").application;
  return s?.application === "cubx-workshop" && s.ready;
});
const shot = (p,name) => p.screenshot({path:path.join(dir,"workshop-"+name+".png")});
const draw = p => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const matrices = p => p.evaluate(() => {
  const host = window.__GRAPHYSX_HOST__;
  return window.__GRAPHYSX__.query({tag:"cubx-piece"}).sort((a,b)=>a.id.localeCompare(b.id)).map(e => {
    const obj = host.world.getEntityObject(e.id);
    obj.updateWorldMatrix(true,false); return obj.matrixWorld.toArray().map(n => +n.toFixed(5) || 0);
  });
});
const layout = async p => {
  const bounds = await p.evaluate(() => {
    const host = window.__GRAPHYSX_HOST__, xs = [], ys = [];
    for (const id of ["cubx-take","cubx-line"]) {
      const root = host.world.getEntityObject(id);
      root.updateWorldMatrix(true,true);
      root.traverseVisible(o => {
        if (!o.isMesh) return;
        const pos = o.geometry.attributes.position;
        for(let i=0;i<pos.count;i++) {
          const v = host.camera.position.clone().fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld).project(host.camera);
          xs.push((1+v.x)*innerWidth/2); ys.push((1-v.y)*innerHeight/2);
        }
      });
    }
    const card = document.querySelector(".gx-cubz-card").getBoundingClientRect();
    return {left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys),
      xmax:card.left>innerWidth*.15?card.left:innerWidth,ymax:card.left>innerWidth*.15?innerHeight:card.top,
      ymin:document.querySelector(".gx-cubz-header").getBoundingClientRect().bottom};
  });
  assert.ok(bounds.left>0 && bounds.right<bounds.xmax && bounds.top>bounds.ymin && bounds.bottom<bounds.ymax,JSON.stringify(bounds));
  checks.push({viewport:p.viewportSize(),bounds});
};
try {
  const p = applySmokeTimeout(await browser.newPage({viewport:{width:1440,height:960},reducedMotion:"reduce"}));
  p.on("pageerror",e=>errors.push(e.message));
  p.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  p.on("response",r=>{if(r.status()>=400)errors.push(r.status()+" "+r.url());});
  await p.goto(new URL("?app=cubx&view=atmel",base).href);
  await p.click('a[href*="view=atelier"]');
  await ready(p); await shot(p,"desktop"); await layout(p);
  assert.equal(await p.locator("[data-tva-take] option").count(),16);
  for (const actor of actors) {
    const name = actor.source.split("/").at(-1);
    await p.selectOption("[data-tva-take]",name);
    const first = await matrices(p), end = actor.ranges[0].end;
    assert.equal((await state(p)).take,name);
    assert.equal(first.length,actor.meshes.length);
    await p.locator("[data-tva-time]").press("End");
    assert.equal((await state(p)).frame,end);
    assert.notDeepEqual(await matrices(p),first,name+" movement");
    checks.push({name,end,pieces:first.length});
  }
  console.log("PASS CubX native range endpoints",actors.length);
  await p.selectOption("[data-tva-take]","CubXRot3.tva");
  await p.click("[data-tva-next]");assert.equal((await state(p)).frame,1);
  await p.click("[data-tva-prev]");assert.equal((await state(p)).frame,0);
  await p.click("[data-tva-play]");
  await p.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.frame===20);
  await p.fill("[data-tva-text]","GRAPHYSX. 03");
  await p.fill("[data-tva-color]","#ff8866");
  await p.click("[data-tva-form] button");await ready(p);await draw(p);
  assert.ok(await p.evaluate(()=>window.__GRAPHYSX__.undo().ok));
  assert.equal(await p.inputValue("[data-tva-text]"),"CUBX");
  assert.ok(await p.evaluate(()=>window.__GRAPHYSX__.redo().ok));await ready(p);
  assert.equal(await p.inputValue("[data-tva-text]"),"GRAPHYSX. 03");
  const slots=await p.evaluate(()=>window.__GRAPHYSX__.query({tag:"cubx-glyph"}).map(e=>e.materialSlots[0].color));
  assert.equal(slots.length,10);assert.ok(slots.every(c=>c==="#ff8866"),JSON.stringify(slots));
  for (const [width,height] of [[390,844],[320,740],[844,390],[1440,960]]) {
    await p.setViewportSize({width,height});await draw(p);await p.click("[data-tva-frame]");await draw(p);
    await shot(p,String(width));await layout(p);
  }
  await p.click("[data-tva-loop]");
  await p.locator(".gx-studio-simple:not([hidden])").waitFor();
  await namedSave(p,"CubX animation");
  const saved = await sceneDocument(p);
  assert.equal(saved.entities.filter(e=>e.behaviors?.some(b=>b.loop)).length,22);
  await p.reload();await p.waitForFunction(()=>JSON.parse(window.render_game_to_text?.()||"{}").studio?.savedName==="CubX animation");
  assert.deepEqual(canonicalScene(await sceneDocument(p)),canonicalScene(saved));
  const start = await matrices(p);
  await p.evaluate(()=>window.__GRAPHYSX__.step(.3));
  assert.notDeepEqual(await matrices(p),start);
  for (const mode of ["still","type"]) {
    await p.goto(new URL("?app=cubx&view=atelier",base).href);await ready(p);
    await p.locator("[data-tva-time]").press("End");
    const pose=await matrices(p);
    await p.click("[data-tva-"+mode+"]");
    await p.locator(".gx-studio-simple:not([hidden])").waitFor();
    if(mode==="still")assert.deepEqual(await matrices(p),pose);
    else assert.equal((await matrices(p)).length,0);
    const doc=await sceneDocument(p);
    assert.equal(doc.entities.filter(e=>e.behaviors?.length).length,0);
    assert.equal(doc.entities.filter(e=>e.type==="model").length,4);
  }
  await p.goto(new URL("?app=cubx",base).href);
  await p.click(".gx-cubz-workshop-link"); await ready(p);
  await p.evaluate(() => {
    const api=window.__GRAPHYSX__, scene=api.exportDocument();
    if(!api.create({...scene,label:"Foreign scene",entities:[{id:"another",type:"box"}]}).ok)throw Error("replace failed");
  });
  assert.equal((await state(p)).foreign,true);
  assert.ok(await p.isDisabled("[data-tva-loop]"));
  await p.click("[data-tva-home]");await p.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual((await sceneDocument(p)).entities.map(e=>e.id),["another"]);
  assert.deepEqual(errors,[]);
  console.log("PASS CubX lettering, responsive framing, Studio pose, text and saved animation playback");
} finally {
  await writeFile(path.join(dir,"cubx-workshop.json"),JSON.stringify({checks,errors},null,2));
  await browser.close();
}
