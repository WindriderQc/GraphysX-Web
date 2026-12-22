import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, namedSave, readStoredScene, sceneDocument, selectStudioObject } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4188/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/ballz2015-early");
await fs.mkdir(output, { recursive: true });
const profile = await fs.mkdtemp(path.join(output, "early-browser-"));
const worldId = "archive-ballz2015-early";
const errors = [];
let context, page;

async function open(url) {
  context = await launchPersistentSmokeContext(profile, { viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" });
  page = applySmokeTimeout(await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto(url);
}

async function ready() {
  await page.waitForFunction(id => {
    const api = window.__GRAPHYSX__, models = api?.query({ type: "model" }) ?? [];
    return api?.state()?.world.id === id && models.length === 3 && models.every(model => model.asset?.status === "ready") &&
      api.query({ ids: ["early-ref-model"] })[0]?.physics?.collider?.effective === "convex-hull" &&
      api.query({ ids: ["early-finish"] })[0]?.physics?.collider?.effective === "trimesh";
  }, worldId);
  await page.waitForFunction(() => {
    const cloud = window.__GRAPHYSX_HOST__.world.getEntityObject("early-planet-earthclouds");
    let ready = false;
    cloud?.traverse(object => { if (object.isMesh && object.material.map?.name === "GraphysXTexture:earth-clouds-alpha") ready = object.material.transparent && !object.material.depthWrite; });
    return ready;
  });
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
}

async function measure() {
  return page.evaluate(() => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    const get = id => world.getEntityObject(id);
    api.pause(true);
    const state = api.exportDocument(), byPrefix = prefix => state.entities.filter(e => e.id.startsWith(prefix));
    const before = {
      column: get("early-column-9").position.y, plane: get("early-airplane-carrier").position.toArray(),
      earth: get("early-planet-earth").quaternion.toArray(), moon: get("early-planet-moon").position.toArray(),
      flame: get("ballz2015-flame").children.find(object => object.isSprite)?.material.map?.name,
    };
    api.step(.5);
    const after = {
      column: get("early-column-9").position.y, plane: get("early-airplane-carrier").position.toArray(),
      earth: get("early-planet-earth").quaternion.toArray(), moon: get("early-planet-moon").position.toArray(),
      flame: get("ballz2015-flame").children.find(object => object.isSprite)?.material.map?.name,
    };
    const bounds = id => {
      const object = get(id);
      object.updateWorldMatrix(true, true);
      const meshes = [];
      object.traverse(mesh => { if (mesh.isMesh) { mesh.geometry.computeBoundingBox(); meshes.push(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld)); } });
      const union = meshes.reduce((result, next) => result.union(next), meshes.shift());
      return union.getSize(object.position.clone()).toArray();
    };
    return {
      flyers: byPrefix("early-flyer-").length, column: byPrefix("early-column-").length,
      pile: byPrefix("early-pile-").length, planets: byPrefix("early-planet-").length, rings: byPrefix("early-ring-").length,
      referenceSize: bounds("early-ref-model"), finishSize: bounds("early-finish"),
      joints: state.joints.length, cloudTexture: state.entities.find(entity => entity.id === "early-planet-earthclouds").material.texture.id, before, after,
    };
  });
}
function check(result) {
  assert.deepEqual([result.flyers, result.column, result.pile, result.planets, result.rings], [8, 10, 21, 5, 60]);
  assert.equal(result.joints, 1);
  assert.equal(result.cloudTexture, "earth-clouds-alpha");
  assert.ok(result.referenceSize.every(size => size > 1.99 && size < 2.08), JSON.stringify(result.referenceSize));
  assert.ok(Math.min(...result.finishSize) < .009 && Math.max(...result.finishSize) > .5);
  assert.ok(result.before.column - result.after.column > .1);
  assert.ok(Math.hypot(...result.before.plane.map((value, axis) => value - result.after.plane[axis])) > .2);
  assert.notDeepEqual(result.before.earth, result.after.earth);
  assert.ok(Math.abs(Math.hypot(result.after.moon[0] + 10, result.after.moon[2]) - 8) < .002);
  assert.ok(result.before.flame && result.after.flame && result.before.flame !== result.after.flame);
}

try {
  await open(new URL("?intro=0", base).href);
  await page.click(".gx-go-archive");
  await page.click('[data-scene-id="archive-ballz2015-early"]');
  await ready();
  await page.locator(".gx-archive-workbench").waitFor();
  await page.click('[data-archive-action="overview"]');
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, "early-overview.png") });
  await page.click('[data-archive-action="early-planets"]');
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, "early-planets.png") });

  await page.goto(new URL("?app=ring-field&field=draft", base).href);
  await page.locator("[data-ring-early]").waitFor();
  await page.click("[data-ring-early]");
  await ready();
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.state().paused), true);
  const observed = await measure();
  check(observed);

  await selectStudioObject(page, "early-ref-model");
  await page.getByLabel("Nom de l’objet", { exact: true }).fill("Mon cube Blender");
  await page.getByLabel("Nom de l’objet", { exact: true }).press("Tab");
  const scene = await sceneDocument(page);
  assert.equal(scene.entities.find(entity => entity.id === "early-ref-model").label, "Mon cube Blender");
  const name = "BallZ2015 premier banc";
  await namedSave(page, name);
  assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page, name))), canonicalScene(scene));
  const saved = page.url();
  await context.close();
  await open(saved);
  await ready();
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(scene));
  const cold = await measure();
  check(cold);
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, "early-cold.png") });
  assert.deepEqual(errors, []);
  await fs.writeFile(path.join(output, "ballz2015-early.json"), JSON.stringify({ passed: true, observed, cold, errors }, null, 2));
  console.log("PASS earlier BallZ2015 archive composition, original assets, physics, planets, flight, two entry points and named cold Studio save.");
} catch (error) {
  await page?.screenshot({ path: path.join(output, "early-failure.png") }).catch(() => {});
  await fs.writeFile(path.join(output, "early-failure.json"), JSON.stringify({ error: error.message, errors }, null, 2));
  throw error;
} finally { await context?.close(); }
