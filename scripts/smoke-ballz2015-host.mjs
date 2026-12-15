import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, namedSave, readStoredScene, sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const address = new URL("?app=ring-field&intro=0", base).href;
const output = path.resolve(process.env.SMOKE_ARTIFACTS || "output/playwright/ballz2015-host");
await mkdir(output, { recursive: true });
const profile = await mkdtemp(path.join(output, "host-profile-"));
const errors = [];
let context, page;

async function openBrowser(viewport = { width: 1280, height: 800 }) {
  context = await launchPersistentSmokeContext(profile, { viewport, reducedMotion: "reduce" });
  page = applySmokeTimeout(context.pages()[0] ?? await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => { if (response.status() >= 400) errors.push(response.status() + " " + response.url()); });
}

async function openPreview() {
  await page.goto(address);
  await page.click("[data-ring-host]");
  await page.locator(".gx-ballz2015-preview:not([hidden])").waitFor();
}

async function capture(name) {
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, name + ".png") });
}

const closeEnough = (actual, expected, tolerance = 1e-5) => assert.ok(
  Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`,
);

async function flameCycle() {
  return page.evaluate(() => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    const current = () => Array.from({ length: 8 }, (_, index) => index + 1)
      .filter(index => world.getEntityObject("ballz2015-flame-frame-" + index).visible);
    api.pause(true);
    const now = world.getClock().elapsedSeconds;
    const start = (Math.floor(now / .8) + 1) * .8 + .025;
    api.step(start - now);
    const frames = [current()];
    for (let i = 0; i < 8; i++) {
      api.step(.1);
      frames.push(current());
    }
    return frames;
  });
}
const expectedCycle = [[1], [2], [3], [4], [5], [6], [7], [8], [1]];

try {
  await openBrowser();
  await openPreview();
  const original = await sceneDocument(page);
  const entity = id => original.entities.find(value => value.id === id);
  const lift = entity("ballz2015-lift-floor");
  const foot = entity("ballz2015-lift-foot");
  assert.deepEqual(lift.transform.position, [0, -10, -9]);
  assert.deepEqual([lift.geometry.width, lift.geometry.height, lift.geometry.depth], [10, .5, 10]);
  assert.equal(lift.physics.mode, "kinematic");
  assert.equal(lift.behaviors[0].carryContacts, true);
  assert.equal(lift.material.texture.id, "checker");
  assert.deepEqual(foot.transform.position, [0, -12, -9]);
  assert.deepEqual([foot.geometry.width, foot.geometry.height, foot.geometry.depth], [3, 1, 3]);
  const flyers = original.entities.filter(value => value.tags?.includes("ballz2015-formation"));
  assert.equal(flyers.length, 8);
  for (let index = 0; index < flyers.length; index++) {
    const flyer = entity(`ballz2015-flyer-${index + 1}`);
    assert.deepEqual(flyer.transform.position, [-25 + 5 * index, 0, -20]);
    assert.deepEqual([flyer.geometry.width, flyer.geometry.height, flyer.geometry.depth], [1.5, 1.5, 1.5]);
    assert.equal(flyer.material.texture.id, "zack");
    assert.equal(flyer.material.color, index === 0 ? "#00ff00" : "#ffffff");
  }
  assert.deepEqual(entity("ballz2015-flame").transform.position, [5, 5, 0]);
  const boxes = original.entities.filter(value => value.tags?.includes("ballz2015-boxes"));
  assert.equal(boxes.length, 32);
  assert.ok(boxes.every(box => box.physics.mode === "dynamic"));
  assert.deepEqual(entity("ballz2015-column-0").transform.position, [3, .02, -2]);
  assert.deepEqual(entity("ballz2015-pile-5-0").transform.position.slice(0, 1), [-.25]);
  assert.deepEqual(entity("ballz2015-test-kinematic").transform.position, [2, 2, -2]);
  assert.equal(entity("ballz2015-test-kinematic").physics.mass, 2);
  const shadedCube = entity("ballz2015-shader");
  assert.equal(shadedCube.material.shader.id, "archive-ppl");
  assert.deepEqual(shadedCube.material.shader.lightPosition, [0, 0, 10]);
  assert.equal(shadedCube.material.shader.bumpAmount, .01);
  assert.equal(shadedCube.material.texture.id, "ballz2015-cube-diffuse");
  assert.equal(shadedCube.material.normalTexture.id, "ballz2015-cube-normal");
  assert.deepEqual(entity("ballz2015-zack").transform.position, [-20, 3, 30]);
  await page.selectOption("[data-host-view]", "ballz2015-boxes");
  await capture("ballz2015-source-piles");
  await page.selectOption("[data-host-view]", "ballz2015-shader");
  await capture("ballz2015-source-cube-shader");
  await page.selectOption("[data-host-view]", "ballz2015-lift");
  const firstFire = entity("ballz2015-flame-frame-1");
  assert.equal(firstFire.behaviors[0].durationSeconds, .8);
  const [,, arrival, departure] = lift.behaviors[0].positions;
  assert.deepEqual(arrival.slice(1), [0, 10.666666666666668, -40]);

  await page.click("[data-host-ride]");
  const riding = await page.evaluate(() => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    const pose = id => world.getEntityObject(id).position.toArray();
    api.pause(true);
    api.step(2);
    const floor = pose("ballz2015-lift-floor");
    const ball = pose("ballz2015-ball");
    const rotation = world.getEntityObject("ballz2015-lift-floor").quaternion.toArray();
    return { floor, ball, rotation };
  });
  assert.ok(riding.floor[1] > -9);
  closeEnough(riding.floor[0], 0);
  closeEnough(riding.floor[1] + 10 + (riding.floor[2] + 9) * (2 / 3), 0);
  assert.deepEqual(riding.rotation, [0, 0, 0, 1]);
  closeEnough(riding.ball[1] - riding.floor[1], .35, .06);
  assert.ok(riding.ball[2] < -9.35, "the moving platform displaces the sphere along the track");
  await capture("ballz2015-slider");

  const stops = await page.evaluate(({ arrival, departure }) => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    const lift = world.getEntityObject("ballz2015-lift-floor");
    api.step(arrival - world.getClock().elapsedSeconds + .23);
    const atGate = lift.position.toArray();
    api.step(departure - world.getClock().elapsedSeconds + .8);
    return { atGate, returning: lift.position.toArray() };
  }, { arrival: arrival[0], departure: departure[0] });
  closeEnough(stops.atGate[2], -40);
  closeEnough(stops.atGate[1], arrival[2]);
  assert.ok(stops.returning[2] > -39);
  closeEnough(stops.returning[1] + 10 + (stops.returning[2] + 9) * (2 / 3), 0);
  await page.selectOption("[data-host-view]", "ballz2015-formation");
  await capture("ballz2015-formation");
  assert.deepEqual(await flameCycle(), expectedCycle);
  await page.selectOption("[data-host-view]", "ballz2015-fire");
  await capture("ballz2015-fire");

  await page.click("[data-host-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const authored = await sceneDocument(page);
  assert.equal(authored.id, original.id);
  assert.deepEqual(authored.entities.find(value => value.id === lift.id).behaviors, lift.behaviors);
  assert.equal(authored.entities.filter(value => value.tags?.includes("ballz2015-formation")).length, 8);
  await namedSave(page, "Mécanismes BallZ2015 QA");
  const studioUrl = page.url();
  assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page, "Mécanismes BallZ2015 QA"))), canonicalScene(authored));
  await context.close();
  context = null;
  await openBrowser({ width: 390, height: 844 });
  await page.goto(studioUrl);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(id => window.__GRAPHYSX__?.exportDocument()?.id === id, authored.id);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(authored));
  await page.waitForFunction(() => window.__GRAPHYSX__.query({ tag: "ballz2015-fire" })
    .filter(entity => entity.type === "model").every(entity => entity.asset.status === "ready"));
  assert.deepEqual(await flameCycle(), expectedCycle);
  await openPreview();
  await page.selectOption("[data-host-view]", "ballz2015-fire");
  await capture("ballz2015-fire-390");
  await page.click("[data-host-back]");
  await page.locator("[data-ring-host]").waitFor();
  assert.deepEqual(errors, []);
  await writeFile(path.join(output, "ballz2015-host.json"), JSON.stringify({
    passed: true, flyerCount: flyers.length, sourceDynamicBoxes: boxes.length, frameSequence: [1, 2, 3, 4, 5, 6, 7, 8, 1],
    riderDisplaced: true, sliderReturned: true, studioAfterRestart: true,
  }) + "\n");
  console.log("PASS BallZ2015 slide axis, carriage contact, source formation and flame cycle, and cold Studio reload");
} finally {
  await context?.close();
}
