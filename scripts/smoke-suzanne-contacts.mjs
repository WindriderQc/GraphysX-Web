import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, namedSave, readStoredScene, sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4274/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/suzanne-contacts");
await fs.mkdir(output, { recursive: true });
const profile = await fs.mkdtemp(path.join(output, "contacts-profile-"));
const errors = [], receipts = [];
let context, page;

async function openBrowser() {
  context = await launchPersistentSmokeContext(profile, { viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" });
  page = applySmokeTimeout(await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("response", response => { if (response.status() >= 400) errors.push(response.status() + " " + response.url()); });
}

async function freeze() {
  await page.locator(".gx-bz-source-hud").waitFor();
  await page.evaluate(() => {
    window.__GRAPHYSX__.pause(true);
    window.__GRAPHYSX_HOST__.setRenderOnDemand(true);
  });
  await drawStudio(page);
}

async function shot(name) {
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, name + ".png") });
}

async function probeSuzanneContacts(name) {
  const proof = await page.evaluate(() => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    const { subjectId, presentation } = api.rules.get();
    const prefix = presentation.sourceId.replace('scene3d-', '');
    const read = id => api.query({ ids: [id] })[0];
    const floor = read(prefix + '-floor'), wall = read(prefix + '-wall-24-0');
    if (!floor || !wall) throw Error('Missing original board colliders');
    const radius = read(subjectId).geometry.radius, scale = radius / .3;
    const floorTop = floor.position[1] + floor.geometry.height / 2;
    const nearWall = wall.position[2] + wall.geometry.depth / 2;
    const place = position => {
      api.pause(true);
      const reset = api.rules.reset();
      if (!reset.ok) throw Error(reset.error);
      // Clear roaming humans from the measurement lane. The two actual
      // board colliders and the saved player physics stay live.
      const actors = api.query({ tag: 'scene3d-human' }).map((entity, index) => ({
        id: entity.id, position: [180 + index, 30, 180], quaternion: [0, 0, 0, 1],
      }));
      world.applyHostPoses(actors);
      if (world.applyHostPoses([{ id: subjectId, position, quaternion: [0, 0, 0, 1] }]) !== 1) {
        throw Error('The source ball must be live');
      }
    };
    const bounce = axis => {
      let incoming = 0;
      for (let tick = 0; tick < 100; tick++) {
        const before = read(subjectId).physics.linearVelocity[axis];
        const step = api.step(1 / 60);
        if (!step.ok) throw Error(step.error);
        const after = read(subjectId).physics.linearVelocity[axis];
        incoming = Math.min(incoming, before);
        if (after > .01 && incoming < -.1) return { incoming: -incoming, outgoing: after, ratio: -after / incoming };
      }
      throw Error('The source ball did not rebound on axis ' + axis);
    };
    place([wall.position[0], floorTop + radius + scale, nearWall + 4 * scale]);
    const ground = bounce(1);
    place([wall.position[0], wall.position[1] + .12, nearWall + radius + .8 * scale]);
    const kick = api.steer(subjectId, { headingDegrees: 0, kick: 1 });
    if (!kick.ok) throw Error(kick.error);
    const barrier = bounce(2);
    return { ground, barrier, wallMode: read(wall.id).physics.mode, wallBefore: wall.position, wallAfter: read(wall.id).position };
  });
  assert.ok(proof.ground.ratio > .22 && proof.ground.ratio < .36, 'Scene3D floor rebound ' + JSON.stringify(proof.ground));
  assert.ok(proof.barrier.ratio > .35 && proof.barrier.ratio < .45, 'Scene3D wall rebound ' + JSON.stringify(proof.barrier));
  assert.equal(proof.wallMode, 'static');
  assert.deepEqual(proof.wallAfter, proof.wallBefore);
  await shot(name);
  receipts.push({ sourceContacts: name, ...proof });
}

try {
  await openBrowser();
  for (const name of ["suzanne1", "suzanne2"]) {
    await page.goto(new URL("?app=native-games&profile=scene3d-" + name + "&intro=0", base).href);
    await page.locator("[data-ng-play]:enabled").waitFor();
    await page.click("[data-ng-play]");
    await freeze();
    await probeSuzanneContacts(name + "-contacts");
  }
  // Start the saved scene from the regular source entry. The previous
  // run has a deliberately staged impact and parked humans.
  await page.goto(new URL("?app=native-games&profile=scene3d-suzanne2&intro=0", base).href);
  await page.locator("[data-ng-play]:enabled").waitFor();
  await page.locator("[data-ng-studio]").click();
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const before = await sceneDocument(page);
  const player = before.entities.find(entity => entity.id === before.rules.subjectId);
  assert.ok(player.physics.principalInertia.every(value => Math.abs(value - .06048) < 1e-9));
  await namedSave(page, "Contacts Suzanne");
  const savedUrl = page.url(), stored = JSON.parse(await readStoredScene(page, "Contacts Suzanne"));
  assert.deepEqual(canonicalScene(stored), canonicalScene(before));
  await context.close();

  await openBrowser();
  await page.goto(savedUrl);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(() => window.__GRAPHYSX__?.exportDocument().id === "native-gameplay-scene3d-suzanne2");
  await page.evaluate(() => {
    window.__GRAPHYSX__.pause(true);
    window.__GRAPHYSX_HOST__.setRenderOnDemand(true);
  });
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(stored));
  await page.click("[data-studio-action=test]");
  await freeze();
  await probeSuzanneContacts("studio-cold-contacts");
  assert.deepEqual(errors, []);
  await fs.writeFile(path.join(output, "suzanne-contacts.json"), JSON.stringify({ passed: true, base, receipts }, null, 2));
  console.log("PASS real Suzanne floor and wall rebounds, fixed walls and exact cold Studio replay");
} catch (error) {
  if (page && !page.isClosed()) await page.screenshot({ path: path.join(output, "suzanne-contacts-failure.png") }).catch(() => {});
  await fs.writeFile(path.join(output, "suzanne-contacts-failure.json"), JSON.stringify({ error: error.message, errors, receipts }, null, 2));
  throw error;
} finally {
  await context?.close();
}
