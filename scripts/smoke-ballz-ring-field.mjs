import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, namedSave, readStoredScene, sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS || "output/playwright/ring-field");
const fixtures = JSON.parse(await readFile(new URL("../src/content/ballz-ring-field.json", import.meta.url)));
const pickupId = "ring-pickup";
await mkdir(output, { recursive: true });
const profile = await mkdtemp(path.join(output, "ring-profile-"));
const errors = [];
let context, page;

async function openBrowser() {
  context = await launchPersistentSmokeContext(profile, { viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  page = applySmokeTimeout(context.pages()[0] ?? await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("response", response => { if (response.status() >= 400) errors.push(response.status() + " " + response.url()); });
}

async function verifyPositions(source) {
  const scene = await sceneDocument(page);
  assert.equal(scene.id, "archive-ring-field-" + source.id);
  assert.equal(scene.entities.length, source.points.length + Number(source.id === "ballz2015"));
  if (source.id === "ballz2015") {
    const effect = scene.entities.find(entity => entity.id === pickupId);
    assert.equal(effect.type, "emitter");
    assert.equal(effect.emitter.preset, "tv3d-ballz2015-pickup-0");
    assert.equal(effect.interactions[0].sound, "coin");
  } else assert.equal(await page.locator("[data-ring-pickup]").isVisible(), false);
  for (const [index, [x, y, z]] of source.points.entries()) {
    const entity = scene.entities.find(e => e.id === "ring-" + (index + 1));
    assert.equal(entity.type, "sphere");
    assert.equal(entity.geometry.radius, .05);
    assert.equal(entity.physics.mode, "static");
    assert.ok(Math.max(...entity.transform.position.map((value, axis) => Math.abs(value - [x, y, -z][axis]))) < 1e-7);
  }
}

async function capture(name) {
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, name + ".png") });
}

async function playPickup(anchor, filename) {
  await page.selectOption("[data-ring-focus]", anchor);
  const before = await page.evaluate(id => ({
    started: window.__GRAPHYSX_HOST__.audio.oneShotCount,
    seed: window.__GRAPHYSX__.query({ ids: [id] })[0].emitter.seed,
  }), pickupId);
  await page.click("[data-ring-pickup]");
  await page.waitForFunction(({ id, started }) => {
    const emitter = window.__GRAPHYSX__.query({ ids: [id] })[0]?.emitter;
    return emitter?.liveParticles > 0 && window.__GRAPHYSX_HOST__.audio.oneShotCount === started + 1;
  }, { id: pickupId, started: before.started });
  const document = await sceneDocument(page);
  const effect = document.entities.find(entity => entity.id === pickupId);
  const target = document.entities.find(entity => entity.id === anchor);
  assert.deepEqual(effect.transform.position, target.transform.position);
  assert.notEqual(effect.emitter.seed, before.seed);
  assert.equal(target.visible, true);
  if (filename) await capture(filename);
}

async function finishPickup() {
  await page.evaluate(() => {
    window.__GRAPHYSX__.pause(true);
    window.__GRAPHYSX__.step(3);
  });
  await page.waitForFunction(id => window.__GRAPHYSX__.query({ ids: [id] })[0]?.emitter?.completed, pickupId);
  const receipt = await page.evaluate(id => window.__GRAPHYSX__.query({ ids: [id] })[0].emitter, pickupId);
  assert.equal(receipt.emittedParticles, 16);
  assert.equal(receipt.liveParticles, 0);
}

async function saveAndReopen(name, document) {
  await namedSave(page, name);
  const address = page.url();
  await context.close();
  context = null;
  await openBrowser();
  await page.goto(address);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(id => window.__GRAPHYSX__?.exportDocument()?.id === id, document.id);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(document));
  assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page, name))), canonicalScene(document));
}

async function focusedRingIsVisible(id) {
  await drawStudio(page);
  const result = await page.evaluate(id => {
    const host = window.__GRAPHYSX_HOST__;
    const ring = host.world.getEntityObject(id);
    const p = ring.getWorldPosition(ring.position.clone()).project(host.camera);
    const x = (.5 + p.x / 2) * innerWidth;
    const y = (.5 - p.y / 2) * innerHeight;
    const card = document.querySelector(".gx-revival-card").getBoundingClientRect();
    const headerBottom = document.querySelector(".gx-revival-header").getBoundingClientRect().bottom;
    return { x, y, visible: x > 0 && x < innerWidth && y > headerBottom && y < innerHeight &&
      !(x >= card.left && x <= card.right && y >= card.top && y <= card.bottom) };
  }, id);
  assert.ok(result.visible, JSON.stringify(result));
}

try {
  await openBrowser();
  await page.goto(new URL("?intro=0", base).href);
  await page.locator(".gx-welcome--center").waitFor();
  await page.click(".gx-go-archive");
  await page.click('[data-scene-id="archive-ring-field"]');
  await page.locator("[data-ring-focus]:enabled").waitFor();
  const [ballz, stockroom, draft] = fixtures;
  await verifyPositions(ballz);
  await focusedRingIsVisible("ring-5");
  await capture("ballz2015-ring-field");
  await playPickup("ring-5", "ballz2015-pickup");
  await finishPickup();
  await page.setViewportSize({ width: 390, height: 844 });
  await playPickup("ring-12", "ballz2015-pickup-390");
  await finishPickup();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.selectOption("[data-ring-source]", stockroom.id);
  await verifyPositions(stockroom);
  await capture("stockroom-ring-field");
  await page.selectOption("[data-ring-source]", draft.id);
  await verifyPositions(draft);
  assert.equal(new URL(page.url()).searchParams.get("field"), "draft");
  for (const viewport of [{ width: 320, height: 720 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport);
    await page.selectOption("[data-ring-focus]", "ring-11");
    await focusedRingIsVisible("ring-11");
    const studio = await page.locator("[data-ring-studio]").boundingBox();
    assert.ok(studio?.height >= 44 && studio.x >= 0 && studio.x + studio.width <= viewport.width);
    await capture("ring-field-" + viewport.width);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await page.locator("[data-ring-focus]:enabled").waitFor();
  await verifyPositions(draft);
  await page.click("[data-ring-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const edit = await page.evaluate(() => window.__GRAPHYSX__.update("ring-1", { label: "Anneau personnalisé" }));
  assert.ok(edit.ok, edit.error);
  const edited = await sceneDocument(page);
  assert.equal(edited.entities.find(e => e.id === "ring-1").label, "Anneau personnalisé");
  await saveAndReopen("Anneaux QA", edited);

  // A cold page can receive the click before Web Audio finishes unlocking.
  await page.addInitScript(() => {
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = function () {
      return new Promise((resolve, reject) => {
        setTimeout(() => resume.call(this).then(resolve, reject), 150);
      });
    };
  });
  await page.goto(new URL("?app=ring-field&intro=0", base).href);
  await page.locator("[data-ring-pickup]:enabled").waitFor();
  await page.evaluate(() => window.__GRAPHYSX_HOST__.audio.listener.context.suspend());
  await playPickup("ring-9");
  await page.click("[data-ring-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const effectEdit = await page.evaluate(id => window.__GRAPHYSX__.update(id, {
    emitter: { preset: "tv3d-ballz2015-pickup-0", lifetimeSeconds: 1.25 },
  }), pickupId);
  assert.ok(effectEdit.ok, effectEdit.error);
  const editedPickup = await sceneDocument(page);
  assert.equal(editedPickup.entities.find(entity => entity.id === pickupId).emitter.lifetimeSeconds, 1.25);
  await saveAndReopen("Ramassage BallZ QA", editedPickup);

  await page.goto(new URL("?app=ring-field&intro=0", base).href);
  await page.locator("[data-ring-focus]:enabled").waitFor();
  const foreign = await page.evaluate(() => {
    const api = window.__GRAPHYSX__;
    const scene = api.exportDocument();
    const replaced = api.create({ ...scene, entities: [{ id: "foreign", type: "box" }] });
    return replaced.ok;
  });
  assert.ok(foreign);
  assert.equal(await page.locator("[data-ring-source]").isDisabled(), true);
  assert.equal(await page.locator("[data-ring-pickup]").isDisabled(), true);
  await page.click("[data-ring-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual((await sceneDocument(page)).entities.map(e => e.id), ["foreign"]);
  assert.deepEqual(errors, []);
  await writeFile(path.join(output, "ballz-ring-field.json"), JSON.stringify({ passed: true, points: fixtures.map(source => source.points.length), pickup: { emitted: 16, retargeted: true, audioStarted: true, studioReload: true } }) + "\n");
  console.log("PASS 75 source placements, BallZ2015 pickup replay with the coin, mobile framing, Studio disk reload and same-ID ownership");
} finally {
  await context?.close();
}
