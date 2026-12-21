import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { launchPersistentSmokeContext, applySmokeTimeout } from "./smoke-harness.mjs";
import { namedSave, readStoredScene, sceneDocument, canonicalScene, drawStudio, selectStudioObject } from "./studio-smoke-helpers.mjs";

const source = JSON.parse(await fs.readFile(new URL("../src/content/stockroom-scenes.json", import.meta.url), "utf8"));
const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4210/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/stockroom-scenes");
await fs.mkdir(output, {recursive: true});
const profile = await fs.mkdtemp(path.join(output, "stockroom-browser-"));
const errors = [], receipts = [];
let context, page;

function raw(id) {
  return Buffer.from(source.documents.find(document => document.id === id).xmlBase64, "base64");
}
async function open(url) {
  context = await launchPersistentSmokeContext(profile, {viewport: {width: 1440, height: 960}, reducedMotion: "reduce", acceptDownloads: true});
  page = applySmokeTimeout(await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {if (message.type() === "error") errors.push(message.text());});
  page.on("response", response => {if (response.status() >= 400) errors.push(response.status() + " " + response.url());});
  page.on("requestfailed", request => {if (request.failure()?.errorText !== "net::ERR_ABORTED") errors.push(request.failure()?.errorText + " " + request.url());});
  await page.goto(url);
}
async function archive(p) {
  await p.goto(new URL("?app=xml-worlds&intro=0", base).href);
  await p.waitForFunction(() => JSON.parse(window.render_game_to_text?.() ?? "{}").application?.ready);
  await p.locator("[data-xml-stockroom] summary").click();
}
async function inspect(id) {
  const document = source.documents.find(entry => entry.id === id);
  await page.waitForFunction(worldId => {
    const api = window.__GRAPHYSX__, models = api?.query({type: "model"});
    return api?.state().world.id === worldId && models.every(model => model.asset?.status === "ready" && model.physics?.collider?.effective !== "pending");
  }, "stockroom-" + id);
  const result = await page.evaluate(xml => {
    const {api,world} = window.__GRAPHYSX_HOST__;
    api.pause(true);
    const expected = [...new DOMParser().parseFromString(xml, "application/xml").querySelectorAll("Obj3D, Object3D")];
    const sourceIndex = entity => Number(entity.tags.find(tag => tag.startsWith("legacy:source-index-")).slice("legacy:source-index-".length));
    const objects = api.exportDocument().entities.filter(entity => entity.tags?.includes("native-source")).sort((a,b)=>sourceIndex(a)-sourceIndex(b));
    const models = objects.filter(object => object.type === "model").map(entity => {
      const root = world.getEntityObject(entity.id);
      root.updateWorldMatrix(true,true);
      const min = [Infinity,Infinity,Infinity], max = [-Infinity,-Infinity,-Infinity];
      root.traverseVisible(mesh => {
        if (!mesh.isMesh) return;
        const vertices = mesh.geometry.attributes.position;
        for (let i = 0; i < vertices.count; i++) {
          const position = root.position.clone().fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld).toArray();
          for (let axis = 0; axis < 3; axis++) {
            min[axis] = Math.min(min[axis], position[axis]); max[axis] = Math.max(max[axis], position[axis]);
          }
        }
      });
      return {id: entity.id, asset: entity.asset, position: entity.transform.position, scale: entity.transform.scale, min, max,
        collider: api.query({ids:[entity.id]})[0].physics?.collider?.effective ?? null};
    });
    return {world: api.state().world.id, objects, models, expected: expected.map(object => ({
      name: object.getAttribute("Name"),
      pos: ["x","y","z"].map(axis => Number(object.querySelector("Pos").getAttribute(axis))),
      scale: ["x","y","z"].map(axis => Number(object.querySelector("Scale").getAttribute(axis))),
    }))};
  }, raw(id).toString("utf8"));
  assert.equal(result.objects.length, document.count);
  assert.equal(new Set(result.objects.map(object => object.id)).size, document.count);
  for (const [i, object] of result.objects.entries()) {
    const expected = result.expected[i];
    assert.ok(object.tags.includes("legacy:source-name-" + expected.name));
    assert.ok(object.label === expected.name || object.label === expected.name + " · " + (i + 1));
    const position = [expected.pos[0], expected.pos[1], -expected.pos[2] || 0];
    if (object.type === "plane") position[1] += expected.scale[1] / 2;
    assert.deepEqual(object.transform.position, position, object.label);
    if (object.type === "box") assert.deepEqual([object.geometry.width, object.geometry.height, object.geometry.depth], expected.scale);
    assert.ok(!object.tags.includes("legacy:unresolved-model"));
  }
  for (const model of result.models) {
    const evidence = source.models.find(modelSource => modelSource.url === model.asset.url);
    assert.ok(evidence);
    for (let axis = 0; axis < 3; axis++) {
      const points = [evidence.bounds.min[axis], evidence.bounds.max[axis]].map(n => (axis === 2 ? -n : n) * model.scale[axis] + model.position[axis]);
      assert.ok(Math.abs(model.min[axis] - Math.min(...points)) < .002, model.id + " source minimum");
      assert.ok(Math.abs(model.max[axis] - Math.max(...points)) < .002, model.id + " source maximum");
    }
  }
  receipts.push({id, sourceObjects: result.objects.length, models: result.models.map(m => ({id: m.id, collider: m.collider, min: m.min,max: m.max}))});
  return result;
}
async function importOriginal(id) {
  const result = await page.evaluate(xml => {
    const api = window.__GRAPHYSX__;
    return api.importLegacyXml(xml);
  }, raw(id).toString("utf8"));
  assert.ok(result.ok, result.error);
  assert.equal(result.value.sourceEntityCount, source.documents.find(document => document.id === id).count);
  return inspect(id);
}
async function measureGate() {
  const sample = await page.evaluate(() => {
    const api = window.__GRAPHYSX__, host = window.__GRAPHYSX_HOST__;
    api.pause(true);
    const entity = api.exportDocument().entities.find(item => item.tags?.includes("stockroom-model:boned-gate"));
    const before = api.query({ids:[entity.id]})[0], track = entity.behaviors[0];
    const samples = [];
    const tick = () => {
      const time = api.state().elapsedSeconds % track.durationSeconds;
      const right = track.positions.findIndex(key => key[0] > time);
      const a = track.positions[Math.max(0, right < 0 ? track.positions.length - 1 : right - 1)];
      const b = right < 0 ? a : track.positions[right];
      const expected = a[2] + (b[2] - a[2]) * (a === b ? 0 : (time - a[0]) / (b[0] - a[0]));
      const actual = api.query({ids:[entity.id]})[0].position[1];
      samples.push({time, actual, expected, error: Math.abs(actual-expected)});
    };
    for (let step = 0; step < 100; step++) {
      const result = api.step(1 / 24); if (!result.ok) throw Error(result.error);
      tick();
    }
    const after = api.query({ids:[entity.id]})[0];
    const anchor = host.world.getEntityObject(entity.id).position;
    const target = [anchor.x - 3.8, anchor.y - 1.2, anchor.z + 1.7];
    host.frameView([target[0] + 6, target[1] + 4.5, target[2] - 10], target, 0);
    return {id: entity.id, collider: before.physics.collider.effective, mode: before.physics.mode, track, before: before.position, after: after.position, samples};
  });
  assert.equal(sample.collider, "convex-hull");
  assert.equal(sample.mode, "kinematic");
  assert.equal(sample.track.positions.length, 200);
  assert.ok(Math.max(...sample.samples.map(s=>s.error)) < .002);
  assert.ok(Math.max(...sample.samples.map(s=>s.actual))-Math.min(...sample.samples.map(s=>s.actual)) > .7);
  return sample;
}

try {
  await open(new URL("?intro=0", base).href);
  await page.locator(".gx-go-archive").click();
  await page.locator('[data-scene-id="archive-xml-worlds"]').click();
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text?.() ?? "{}").application?.ready);
  await page.locator("[data-xml-stockroom] summary").click();
  assert.equal(await page.locator("[data-xml-stockroom-picker] option").count(), 6);
  await page.selectOption("[data-xml-stockroom-picker]", "base-scene");
  const download = page.waitForEvent("download");
  await page.click("[data-xml-stockroom-download]");
  const file = await download, downloaded = await file.path();
  assert.equal(file.suggestedFilename(), "BaseScene.xml");
  assert.equal(createHash("sha256").update(await fs.readFile(downloaded)).digest("hex"), source.documents[0].sha256);
  await page.click("[data-xml-stockroom-open]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const baseScene = await inspect("base-scene");
  assert.ok(baseScene.objects.every(object => object.type === "box" && object.physics.mode === "static"));
  assert.ok(baseScene.objects.every(object => object.transform.position.every(value => value === 0) && object.geometry.width === 10));
  await drawStudio(page); await page.screenshot({path:path.join(output,"stockroom-base-scene.png")});

  const test1 = await importOriginal("test1");
  assert.equal(test1.objects[0].physics.mode, "static");
  const suzanne1 = await importOriginal("suzanne1");
  assert.equal(suzanne1.models.length, 1);
  assert.equal(suzanne1.objects.find(object=>object.type==="plane").material.texture.id,"zack");
  const backup = await importOriginal("suzanne1-backup");
  assert.equal(backup.models.length, 3);
  assert.equal(backup.models.filter(model=>model.collider==="trimesh").length,2);

  await archive(page);
  const originalVersion = "suzanne1-v1-0";
  await page.selectOption("[data-xml-stockroom-picker]", originalVersion);
  const xmlDownload = page.waitForEvent("download");
  await page.click("[data-xml-stockroom-download]");
  assert.deepEqual(await fs.readFile(await (await xmlDownload).path()), raw(originalVersion));
  await page.click("[data-xml-stockroom-open]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const original = await inspect(originalVersion);
  assert.equal(original.models.length, 7);
  assert.equal(original.models.filter(model=>model.collider==="trimesh").length,4);
  assert.equal(original.models.filter(model=>model.collider==="convex-hull").length,2);
  // The dense Airplane.x uses the existing automatic bounding-box collider.
  assert.equal(original.models.find(model=>model.id==="airplane").collider,"auto");
  const sourceObject = name => original.objects.find(object => object.label === name);
  assert.deepEqual([sourceObject("TestGravity").physics.mode,sourceObject("TestGravity").physics.material], ["dynamic","wall"]);
  assert.deepEqual([sourceObject("Suzanne1").physics.mode,sourceObject("Suzanne1").physics.material], ["static","ground"]);
  assert.deepEqual([sourceObject("Suzanne1.RotatorCube").physics.mode,sourceObject("Suzanne1.RotatorCube").physics.material], ["static","wall"]);
  assert.equal(sourceObject("Airplane").physics.mode,"kinematic");
  assert.equal(sourceObject("Suzanne1.Piston").physics.material,"finish");
  const gravityId = sourceObject("TestGravity").id;
  const fall = await page.evaluate(id => {
    const api = window.__GRAPHYSX__;
    api.pause(true);
    const initial = api.query({ids:[id]})[0].position[1];
    const result = api.step(.5);
    if (!result.ok) throw Error(result.error);
    return initial - api.query({ids:[id]})[0].position[1];
  }, gravityId);
  assert.ok(fall > .5);
  await selectStudioObject(page, gravityId);
  await page.getByLabel("Nom de l’objet",{exact:true}).fill("TestGravity · atelier");
  await page.getByLabel("Nom de l’objet",{exact:true}).press("Tab");
  const originalEdit = await sceneDocument(page);
  await namedSave(page,"Suzanne V1_0 · atelier");
  assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page,"Suzanne V1_0 · atelier"))),canonicalScene(originalEdit));
  const originalUrl = page.url();
  await context.close();
  await open(originalUrl);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(id=>{
    const api=window.__GRAPHYSX__, models=api?.query({type:"model"})??[];
    return api?.state().world.id===id&&models.length===7&&models.every(model=>model.asset?.status==="ready"&&model.physics?.collider?.effective!=="pending");
  },originalEdit.id);
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(originalEdit));
  await drawStudio(page); await page.screenshot({path:path.join(output,"suzanne-v1-0-studio-cold.png")});
  receipts.push({id:originalVersion,fall,namedSave:true,cold:true});

  await archive(page);
  await page.selectOption("[data-xml-stockroom-picker]", "suzanne2");
  await page.click("[data-xml-stockroom-open]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const suzanne2 = await inspect("suzanne2");
  assert.equal(suzanne2.models.length, 2);
  const gameGate = await measureGate();
  await drawStudio(page); await page.screenshot({path:path.join(output,"stockroom-boned-gate.png")});
  const beforePause = await page.evaluate(id=>window.__GRAPHYSX__.query({ids:[id]})[0].position,gameGate.id);
  await drawStudio(page);
  assert.deepEqual(await page.evaluate(id=>window.__GRAPHYSX__.query({ids:[id]})[0].position,gameGate.id),beforePause);
  await selectStudioObject(page,gameGate.id);
  await page.getByLabel("Nom de l’objet",{exact:true}).fill("BonedGate · ma version");
  await page.getByLabel("Nom de l’objet",{exact:true}).press("Tab");
  const expected = await sceneDocument(page);
  assert.equal(expected.entities.find(entity=>entity.id===gameGate.id).label,"BonedGate · ma version");
  await namedSave(page,"StockRoom Suzanne 2");
  assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page,"StockRoom Suzanne 2"))),canonicalScene(expected));
  const savedUrl=page.url();
  await context.close();
  await open(savedUrl);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(({id,gateId})=>{
    const api=window.__GRAPHYSX__,models=api?.query({type:"model"})??[];
    return api?.state()?.world.id===id&&models.length===2
      &&models.every(model=>model.asset?.status==="ready")
      &&api.query({ids:[gateId]})[0]?.physics?.collider?.effective==="convex-hull";
  },{id:expected.id,gateId:gameGate.id});
  assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(expected));
  const coldGate=await measureGate();
  assert.deepEqual(coldGate.track,gameGate.track);
  await drawStudio(page); await page.screenshot({path:path.join(output,"stockroom-studio-cold.png")});
  receipts.push({id:"cold-gate", samples: coldGate.samples, namedSave:true});
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(output,"stockroom-scenes.json"),JSON.stringify({base,passed:true,receipts,errors},null,2));
  console.log("PASS StockRoom and BallZ2015: six original XML documents, 36 active records, eight real mesh bindings, animated gate, source downloads, Studio edits and cold saves");
} catch (error) {
  if (page && !page.isClosed()) await page.screenshot({path:path.join(output,"stockroom-failure.png")}).catch(()=>{});
  await fs.writeFile(path.join(output,"stockroom-failure.json"),JSON.stringify({error:error.message,receipts,errors},null,2));
  throw error;
} finally { await context?.close(); }
