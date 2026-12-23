import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { launchPersistentSmokeContext, applySmokeTimeout } from "./smoke-harness.mjs";
import { namedSave, readStoredScene, sceneDocument, canonicalScene, drawStudio, selectStudioObject } from "./studio-smoke-helpers.mjs";

const source = JSON.parse(await fs.readFile(new URL("../src/content/stockroom-scenes.json", import.meta.url), "utf8"));
const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4210/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/scene3d-editor");
await fs.mkdir(output, {recursive: true});
const profile = await fs.mkdtemp(path.join(output, "editor-browser-"));
const errors = [], receipts = [];
let context, page;

function raw(id) {
  return Buffer.from(source.documents.find(document => document.id === id).xmlBase64, "base64");
}
async function open(url, mobile = false) {
  context = await launchPersistentSmokeContext(profile, {viewport: mobile ? {width: 390, height: 844} : {width: 1440, height: 960}, hasTouch: mobile, isMobile: mobile, reducedMotion: "reduce", acceptDownloads: true});
  page = applySmokeTimeout(await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {if (message.type() === "error") errors.push(message.text());});
  page.on("response", response => {if (response.status() >= 400) errors.push(response.status() + " " + response.url());});
  page.on("requestfailed", request => {if (request.failure()?.errorText !== "net::ERR_ABORTED") errors.push(request.failure()?.errorText + " " + request.url());});
  await page.goto(url);
}
const tools = async () => {
  await page.click("[data-studio-action=scene3d]");
  await page.locator(".gx-scene3d-tools[open]").waitFor();
};
const view = async name => {
  await tools(); await page.click("[data-s3-view="+name+"]"); await drawStudio(page);
};
const shot = async name => {
  await drawStudio(page); await page.screenshot({path:path.join(output,"scene3d-"+name+".png")});
};
const studio = async () => {
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(()=>window.__GRAPHYSX__?.state()?.world.id==="archive-scene3d-editor");
};
const models = () => page.waitForFunction(()=>window.__GRAPHYSX__.query({type:"model"}).every(m=>m.asset.status==="ready"));
const file = async buffer => {
  await tools();
  const chooser=page.waitForEvent("filechooser");
  await page.click("[data-s3-file]");
  await (await chooser).setFiles({name:"input.xml",mimeType:"application/xml",buffer});
};
const scene = () => sceneDocument(page);
const add = async id => {
  await tools();
  await page.locator(".gx-scene3d-tools select").selectOption(id);
  await page.click("[data-s3-append]"); await drawStudio(page);
};
const testCube = async () => {
  await view("surface");
  await page.waitForFunction(()=>{
    const obj=window.__GRAPHYSX_HOST__.world.getEntityObject("editor-test-cube");
    let ok=false;
    obj?.traverse(m=>{
      if(m.material?.map && m.material.normalMap && m.material.userData.graphysxArchivePplShader?.fragmentShader.includes("gxPplBumpAmount")) ok=true;
    });
    return ok;
  });
};
try {
  await open(new URL("?intro=0",base).href);
  await page.click(".gx-go-archive");
  await page.click('[data-scene-id="archive-scene3d-editor"]');
  await studio();
  const first=await scene();
  assert.equal(first.entities.length,11);
  assert.equal(first.entities.filter(e=>e.tags?.includes("scene3d-planets")).length,5);
  await shot("atelier"); await view("entry"); await shot("entry");
  for (const action of ["aim","move"]) {
    await selectStudioObject(page,"editor-test-sphere");
    await tools(); await page.click("[data-s3-"+action+"]");
    await page.mouse.click(655,610); await drawStudio(page);
    const pose=(await scene()).entities.find(e=>e.id==="editor-test-sphere").transform;
    if(action==="aim") assert.ok(Math.hypot(...pose.rotationDegrees)>1);
    else assert.ok(Math.abs(Math.hypot(pose.position[0]-3,pose.position[1]-1.5,pose.position[2])-1/6)<.002);
    await page.click("[data-studio-action=undo]");
    assert.deepEqual(canonicalScene(await scene()),canonicalScene(first));
  }
  await view("planets"); await shot("planets");
  await page.waitForFunction(()=>{
    const cloud=window.__GRAPHYSX_HOST__.world.getEntityObject("scene3d-clouds");
    let ready=false;
    cloud?.traverse(object=>{
      if(object.isMesh&&object.material.map?.name==="GraphysXTexture:earth-clouds-alpha")
        ready=object.material.transparent&&!object.material.depthWrite;
    });
    return ready;
  });
  await testCube(); await shot("ppl");
  await view("drop");
  for(const key of ["axes","physics"]) { await tools();await page.click("[data-s3-"+key+"]"); }
  const debug = () => page.evaluate(()=>{
    const host=window.__GRAPHYSX_HOST__;
    const lines=host.scene.getObjectByName("Scene3D physics");
    const vertices=lines?.geometry.attributes.position?.array;
    let top=-Infinity;
    if(vertices) for(let i=1;i<lines.geometry.drawRange.count*3;i+=3) top=Math.max(top,vertices[i]);
    return {axes:!!host.scene.getObjectByName("Scene3D axes"),vertices:lines?.geometry.drawRange.count??0,top};
  });
  await shot("physics");
  const initial=await debug();
  assert.ok(initial.axes && initial.vertices>=48 && initial.top>=20,JSON.stringify(initial));
  assert.deepEqual(canonicalScene(await scene()),canonicalScene(first));
  const y=await page.evaluate(()=>{
    const api=window.__GRAPHYSX__;
    api.pause(true);
    const sample=()=>api.query({ids:["editor-test-cube"]})[0].position[1];
    const heights=[sample()];
    for(let i=0;i<4;i++){api.step(1);heights.push(sample());}
    return heights;
  });
  console.log("Drop samples",y);
  assert.ok(y[0]===20 && y[1]<19 && y.at(-1)>.45 && y.at(-1)<.6);
  await drawStudio(page);
  const landed=await debug();assert.ok(landed.top<2,JSON.stringify(landed));
  receipts.push({initial,landed});
  for(const key of ["axes","physics"]) { await tools();await page.click("[data-s3-"+key+"]"); }
  assert.equal((await debug()).vertices,0);
  await view("entry");await shot("landed");
  receipts.push({ppl:true,y});
  await tools();await page.click("[data-s3-cube]");
  assert.equal((await scene()).entities.length,12);
  await page.click("[data-studio-action=undo]");
  assert.deepEqual(canonicalScene(await scene()),canonicalScene(first));
  await add("suzanne2");await models();
  const combined=await scene();
  const gate=combined.entities.find(e=>e.tags?.includes("stockroom-model:boned-gate"));
  assert.ok(gate?.behaviors?.[0].positions.length>1);
  assert.deepEqual(combined.environment,first.environment);
  assert.equal(combined.entities.filter(e=>e.type.endsWith("-light")).length,3);
  await file(raw("suzanne2"));
  await page.waitForFunction(n=>window.__GRAPHYSX__.state().entityCount>n,combined.entities.length);
  const twice=await scene();
  assert.equal(twice.entities.length,combined.entities.length*2-first.entities.length);
  assert.equal(new Set(twice.entities.map(e=>e.id)).size,twice.entities.length);
  await page.click("[data-studio-action=undo]");
  assert.deepEqual(canonicalScene(await scene()),canonicalScene(combined));
  await page.click("[data-studio-action=redo]");
  assert.deepEqual(canonicalScene(await scene()),canonicalScene(twice));
  await page.click("[data-studio-action=undo]");
  await file(Buffer.from("<invalid/>"));
  await page.waitForFunction(()=>document.querySelector(".gx-studio-status").textContent.includes("no Object3D"));
  assert.deepEqual(canonicalScene(await scene()),canonicalScene(combined));
  await selectStudioObject(page,gate.id);
  const field=page.getByLabel("Nom de l’objet",{exact:true});
  await field.fill("Portail orbital");await field.press("Tab");
  const expected=await scene();assert.equal(expected.entities.find(e=>e.id===gate.id).label,"Portail orbital");
  await namedSave(page,"Atelier Scene3D");
  assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page,"Atelier Scene3D"))),canonicalScene(expected));
  const download=page.waitForEvent("download");
  await page.locator(".gx-studio-file summary").click();
  await page.click("[data-studio-action=export]");
  const exported=path.join(output,"scene3d-export.json");
  await (await download).saveAs(exported);
  assert.deepEqual(canonicalScene(JSON.parse(await fs.readFile(exported,"utf8"))),canonicalScene(expected));
  const saved=page.url();
  await context.close();await open(saved);await studio();await models();
  assert.deepEqual(canonicalScene(await scene()),canonicalScene(expected));
  await testCube();
  const chooser=page.waitForEvent("filechooser");
  await page.locator(".gx-studio-file summary").click();
  await page.click("[data-studio-action=import]");
  await (await chooser).setFiles(exported);
  await page.waitForFunction(()=>document.querySelector(".gx-studio-status").textContent.includes("scene3d-export"));
  await models();
  assert.deepEqual(canonicalScene(await scene()),canonicalScene(expected));
  const range=await page.evaluate(id=>{
    const api=window.__GRAPHYSX__,values=[];
    api.pause(true);
    for(let i=0;i<100;i++){api.step(1/24);values.push(api.query({ids:[id]})[0].position[1]);}
    return Math.max(...values)-Math.min(...values);
  },gate.id);
  assert.ok(range>.05);
  receipts.push({cold:true,reimport:true,gateRange:range,entities:expected.entities.length,duplicate:twice.entities.length});
  console.log("PASS animated gate, duplicate, undo, malformed XML, edit and cold Studio save");
  await context.close();
  await open(new URL("?host=editor&studio=simple&atelier=scene3d",base).href,true);await studio();
  await page.locator("[data-studio-action=scene3d]").tap();
  await shot("mobile-tools");
  await page.locator("[data-s3-view=planets]").tap();await shot("mobile-view");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await add("test1");
  assert.equal((await scene()).entities.length,12);
  await tools();
  page.once("dialog",d=>d.accept());
  await page.locator(".gx-scene3d-tools select").selectOption("test1");
  await page.locator("[data-s3-open]").tap();
  assert.equal((await scene()).id,"stockroom-test1");
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(output,"scene3d-result.json"),JSON.stringify({base,receipts,mobile:true,errors},null,2));
  console.log("PASS Scene3D touch and StockRoom addition");
} catch(error) {
  console.error(error);
  await page?.screenshot({path:path.join(output,"scene3d-failure.png"),timeout:5000}).catch(()=>{});
  console.error(errors.slice(0,5),await page.evaluate(()=>document.querySelector(".gx-studio-status")?.textContent).catch(()=>null));
  throw error;
} finally {
  await context?.close();
  await fs.rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:400});
}
