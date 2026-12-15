import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, namedSave, readStoredScene, sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const address = new URL("?app=ring-field&intro=0", base).href;
const output = path.resolve(process.env.SMOKE_ARTIFACTS || "output/playwright/ballz2015-course");
const ballId = "ballz2015-ball";
const pickupId = "ballz2015-burst";
await mkdir(output, { recursive: true });
const profile = await mkdtemp(path.join(output, "ballz-course-"));
const errors = [];
let context, page;

async function openBrowser() {
  context = await launchPersistentSmokeContext(profile, { viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  page = applySmokeTimeout(context.pages()[0] ?? await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => { if (response.status() >= 400) errors.push(response.status() + " " + response.url()); });
}

async function capture(name) {
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, name + ".png") });
}

async function parkNearRing(ringId, dx, dz) {
  await page.evaluate(({ ballId, ringId, dx, dz }) => {
    const api = window.__GRAPHYSX__;
    const [x, y, z] = api.query({ ids: [ringId] })[0].position;
    api.pause(true);
    const pose = api.update(ballId, { transform: { position: [x + dx, y + .025, z + dz] } });
    if (!pose.ok) throw Error(pose.error);
    const steer = api.steer(ballId, { headingDegrees: 0, thrust: 0, turn: 0 });
    if (!steer.ok) throw Error(steer.error);
    api.step(1 / 30);
  }, { ballId, ringId, dx, dz });
}

try {
  await openBrowser();
  await page.goto(address);
  await page.click("[data-ring-play]");
  await page.locator(".gx-bz-hud").waitFor();
  assert.equal(await page.locator(".gx-ring-field .gx-revival-header").isVisible(), false);
  const started = await sceneDocument(page);
  assert.equal(started.id, "archive-ballz2015-course");
  const ball = started.entities.find(entity => entity.id === ballId);
  assert.deepEqual(ball.transform.position, [-2, 1.5, 2]);
  assert.equal(ball.geometry.radius, .1);
  assert.equal(ball.physics.mass, 5);
  assert.equal(started.entities.find(entity => entity.id === "ballz2015-arena").physics.collider, "trimesh");
  assert.equal(started.rules.collectibles.targetCount, 2);
  assert.ok(Math.abs(started.rules.collectibles.proximityRadius - .15) < 1e-12);
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.rules.status().collectibleCount), 12);
  await page.waitForFunction(id => window.__GRAPHYSX__.query({ ids: [id] })[0].position[1] < 1.4, ballId);
  assert.ok(await page.evaluate(id => {
    const world = window.__GRAPHYSX_HOST__.world;
    const ball = world.getEntityObject(id);
    const aim = world.getEntityObject("ballz2015-ball-aim");
    return ball.getWorldPosition(ball.position.clone()).distanceTo(aim.getWorldPosition(aim.position.clone())) < 1e-6;
  }, ballId), "The FireArrow stays inside the physical ball");
  await capture("ballz2015-course");

  // These two spheres overlap along the axes, but their surfaces are apart.
  await parkNearRing("ring-1", .116, .116);
  assert.deepEqual(await page.evaluate(() => window.__GRAPHYSX__.rules.status().collected), []);

  // Roll toward the ring using the real keyboard handler on the recovered surface.
  await parkNearRing("ring-1", 0, .45);
  const audioBefore = await page.evaluate(() => {
    window.__GRAPHYSX__.pause(false);
    return window.__GRAPHYSX_HOST__.audio.oneShotCount;
  });
  await page.keyboard.down("ArrowUp");
  try {
    await page.waitForFunction(() => window.__GRAPHYSX__.rules.status().collected.includes("ring-1"));
  } finally {
    await page.keyboard.up("ArrowUp");
  }
  await page.waitForFunction(({ pickupId, audioBefore }) => {
    const { emitter } = window.__GRAPHYSX__.query({ ids: [pickupId] })[0];
    return emitter.liveParticles > 0 && window.__GRAPHYSX_HOST__.audio.oneShotCount === audioBefore + 1;
  }, { pickupId, audioBefore });
  assert.equal(await page.locator(".gx-ballz2015-records").isVisible(), false);
  const first = await sceneDocument(page);
  assert.equal(first.entities.find(entity => entity.id === "ring-1").visible, false);
  assert.deepEqual(first.entities.find(entity => entity.id === pickupId).transform.position,
    first.entities.find(entity => entity.id === "ring-1").transform.position);
  await capture("ballz2015-contact");

  // Re-entering the same ring must not score twice. The second contact opens the board.
  await parkNearRing("ring-1", 0, 0);
  assert.deepEqual(await page.evaluate(() => window.__GRAPHYSX__.rules.status().collected), ["ring-1"]);
  await parkNearRing("ring-2", 0, 0);
  await page.locator(".gx-ballz2015-records[open]").waitFor();
  assert.equal(await page.locator(".gx-ballz2015-records").evaluate(dialog => getComputedStyle(dialog).backgroundColor), "rgb(16, 41, 54)");
  await page.waitForFunction(count => window.__GRAPHYSX_HOST__.audio.oneShotCount === count + 2, audioBefore);
  const finish = await page.evaluate(() => window.__GRAPHYSX__.rules.status());
  assert.equal(finish.phase, "complete");
  assert.deepEqual(finish.collected, ["ring-1", "ring-2"]);
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.query({ tag: "ballz2015-course-ring" }).filter(ring => ring.visible).length), 10);
  await page.locator(".gx-ballz2015-records input").fill("Pilote QA");
  await page.click("[data-course-save] button[type=submit]");
  await page.waitForFunction(() => document.querySelector("[data-course-record-status]")?.textContent === "Temps enregistré.");
  await capture("ballz2015-record");

  await page.click("[data-course-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.equal(await page.locator(".gx-ring-field").count(), 0);
  const studio = await sceneDocument(page);
  assert.equal(studio.id, started.id);
  assert.deepEqual(studio.rules, started.rules);
  assert.equal(studio.entities.filter(entity => entity.tags?.includes("ballz2015-course-ring") && entity.visible).length, 12);
  await namedSave(page, "Course BallZ2015 QA");
  const studioUrl = page.url();
  const saved = JSON.parse(await readStoredScene(page, "Course BallZ2015 QA"));
  assert.deepEqual(canonicalScene(saved), canonicalScene(studio));
  await context.close();
  context = null;
  await openBrowser();
  await page.goto(studioUrl);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(id => window.__GRAPHYSX__?.exportDocument()?.id === id, studio.id);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(studio));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(address);
  await page.click("[data-ring-records]");
  await page.locator("[data-course-records] li").waitFor();
  assert.match(await page.locator("[data-course-records] li").textContent(), /Pilote QA/);
  await capture("ballz2015-record-390");
  await page.click("[data-course-close]");
  await page.selectOption("[data-ring-source]", "stockroom");
  assert.equal(await page.locator("[data-ring-play]").isVisible(), false);
  await page.selectOption("[data-ring-source]", "ballz2015");
  await page.click("[data-ring-play]");
  await page.locator(".gx-bz-hud").waitFor();
  const external = await page.evaluate(() => {
    const api = window.__GRAPHYSX__;
    return api.create({ ...api.exportDocument(), label: "Composition externe QA" }).ok;
  });
  assert.ok(external);
  assert.equal(await page.locator("[data-ring-play]").isDisabled(), true);
  await page.click("[data-gx-source-studio]");
  await page.waitForFunction(() => document.documentElement.dataset.gxMode === "editor");
  assert.equal((await sceneDocument(page)).label, "Composition externe QA");
  assert.deepEqual(errors, []);
  await writeFile(path.join(output, "ballz2015-course.json"), JSON.stringify({
    passed: true, rejectedDiagonalNearMiss: true, collected: finish.collected,
    recordsAfterRestart: true, studioRoundTrip: true,
  }) + "\n");
  console.log("PASS BallZ2015 sphere contacts, original pickup cues, two-ring results, durable records and Studio reload");
} finally {
  await context?.close();
}
