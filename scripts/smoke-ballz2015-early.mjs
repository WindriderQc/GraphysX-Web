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
  context = await launchPersistentSmokeContext(profile, { viewport: { width: 1440, height: 960 }, reducedMotion: "reduce", acceptDownloads: true });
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
      cube: get("early-test-kinematic").position.y,
      column: get("early-column-9").position.y, plane: get("early-airplane-carrier").position.toArray(),
      earth: get("early-planet-earth").quaternion.toArray(), moon: get("early-planet-moon").position.toArray(),
      flame: get("ballz2015-flame").children.find(object => object.isSprite)?.material.map?.name,
    };
    api.step(.5);
    const after = {
      cube: get("early-test-kinematic").position.y,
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
      sky: state.environment.dayNight, routeVisible: get("early-airplane-path").visible,
    };
  });
}
function check(result, rings = 60) {
  assert.deepEqual([result.flyers, result.column, result.pile, result.planets, result.rings], [8, 10, 21, 5, rings]);
  assert.equal(result.joints, 1);
  assert.ok(result.routeVisible);
  assert.deepEqual([result.sky.cycleSeconds, result.sky.day.sky, result.sky.night.sky], [43.2, "skyx", "clearnight"]);
  assert.ok(result.before.cube - result.after.cube > .1);
  assert.equal(result.cloudTexture, "earth-clouds-alpha");
  assert.ok(result.referenceSize.every(size => size > 1.99 && size < 2.08), JSON.stringify(result.referenceSize));
  assert.ok(Math.min(...result.finishSize) < .009 && Math.max(...result.finishSize) > .5);
  assert.ok(result.before.column - result.after.column > .1);
  assert.ok(Math.hypot(...result.before.plane.map((value, axis) => value - result.after.plane[axis])) > .2);
  assert.notDeepEqual(result.before.earth, result.after.earth);
  assert.ok(Math.abs(Math.hypot(result.after.moon[0] + 10, result.after.moon[2]) - 8) < .002);
  assert.ok(result.before.flame && result.after.flame && result.before.flame !== result.after.flame);
}

async function playBench() {
  await page.click('[data-studio-action="test"]');
  await page.locator('[data-gx-bench-stage="ring"]').waitFor();
  const initial = await page.evaluate(() => {
    const api = window.__GRAPHYSX__;
    api.pause(true);
    const run = api.rules.status();
    return { start: api.events().sequence, score: run.collected.length, inventory: run.collectibleCount };
  });
  assert.equal(initial.inventory, 62);
  const stage = target => page.click(`[data-gx-bench-stage="${target}"]`);
  await page.keyboard.press("c");
  await page.keyboard.press("c");
  const sample = seconds => page.evaluate(({ seconds, start }) => {
    const api = window.__GRAPHYSX__;
    const ball = () => api.query({ ids: ["ballz2015-lift-test-driver"] })[0];
    const origin = ball().position;
    api.step(seconds);
    const run = api.rules.status();
    return {
      origin, position: ball().position, velocity: ball().physics.linearVelocity,
      score: run.collected.length, lap: run.lap, phase: run.phase, collected: run.collected,
      burst: api.query({ ids: ["early-pickup"] })[0].emitter,
      sounds: api.events(start).events.filter(event => event.type === "interaction.sound").map(event => event.data.sound),
    };
  }, { seconds, start: initial.start });
  await stage("ring");
  // Allow the ball to reach the ring and the source emitter to run its first 100 ms interval.
  const pickup = await sample(.22);
  assert.equal(pickup.score, initial.score + 1, JSON.stringify(pickup));
  assert.deepEqual(pickup.sounds, ["coin"]);
  assert.ok(pickup.burst.liveParticles > 0 && pickup.burst.liveParticles <= 16, JSON.stringify(pickup));
  assert.equal(pickup.burst.enabled, false);
  assert.equal(pickup.collected.at(-1), "early-ring-0");
  await page.waitForFunction(score => document.querySelector(".gx-bz-status")?.textContent.includes("Score : " + score), pickup.score);
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, "early-pickup.png") });
  await stage("early-finish");
  const arrival = await sample(.1);
  assert.equal(arrival.lap, 1, JSON.stringify(arrival));
  assert.deepEqual(arrival.collected, pickup.collected);
  assert.equal(arrival.phase, "running");
  assert.ok(Math.abs(arrival.position[0]) < .001 && Math.abs(arrival.position[2]) < .001);
  assert.equal((await sample(.05)).lap, 1);
  await stage("early-finish");
  assert.equal((await sample(.1)).lap, 2);
  await page.waitForFunction(() => document.querySelector(".gx-bz-status")?.textContent.includes("Lap : 2"));
  await stage("early-flyer-0");
  await sample(.18);
  await page.keyboard.down("ArrowUp");
  const drive = await sample(.15);
  await page.keyboard.up("ArrowUp");
  assert.ok(drive.position[2] < drive.origin[2] - .01, JSON.stringify(drive));
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, "early-wood.png") });
  await page.keyboard.press("Space");
  const jump = await sample(1 / 60);
  assert.ok(jump.velocity[1] > 0, JSON.stringify(jump));
  assert.equal(jump.sounds.at(-1), "jump");
  await page.keyboard.press("Space");
  assert.deepEqual((await sample(1 / 60)).sounds, jump.sounds);
  // The original draft includes several coincident points. One update must count every hit.
  const stacked = await page.evaluate(() => {
    const { world, api } = window.__GRAPHYSX_HOST__;
    const position = api.query({ ids: ["early-ring-21"] })[0].position;
    const before = api.rules.status().collected.length;
    const expected = api.query({ tag: "early-collectible" }).filter(ring => ring.visible &&
      Math.hypot(...ring.position.map((axis, i) => axis - position[i])) < .07).length;
    world.stageRunSubject(position);
    api.step(1 / 60);
    const observed = api.rules.status().collected.length - before;
    return { expected, observed };
  });
  assert.ok(stacked.expected > 1);
  assert.equal(stacked.observed, stacked.expected);
  await page.getByRole("button", { name: "Rejouer", exact: true }).click();
  assert.equal(await page.evaluate(() => window.__GRAPHYSX_HOST__.mode), "play");
  await page.waitForFunction(() => {
    const api = window.__GRAPHYSX__;
    return api.rules.status()?.lap === 0 && api.query({ ids: ["early-ring-0"] })[0]?.visible &&
      api.query({ ids: ["early-finish"] })[0]?.physics?.collider?.effective === "trimesh";
  });
  await page.click("[data-gx-source-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  return { initial, pickup, arrival, drive, jump, stacked };
}

// A separate, editable test arrangement. The original XML and Finish pose are saved above.
// Place the captured ring on the platform and the plate in the path of its ascent.
async function playLiftLap() {
  const lift = "ballz2015-lift-floor";
  const setup = await page.evaluate(lift => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    const floor = api.query({ ids: [lift] })[0];
    const [x,y,z] = floor.position;
    const top = y + floor.geometry.height / 2;
    const plate = world.getEntityObject("early-finish");
    const center = plate.position.clone();
    plate.updateWorldMatrix(true, true);
    let bounds;
    plate.traverse(mesh => {
      if (!mesh.isMesh) return;
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
      bounds = bounds ? bounds.union(box) : box;
    });
    if (!bounds) throw Error("Missing Finish bounds");
    bounds.getCenter(center).sub(plate.position);
    const result = api.transaction([
      { op: "update", id: "early-ring-60", patch: { transform: { position: [x, top + .02, z] } } },
      { op: "update", id: "early-finish", patch: { transform: { position: [x - center.x, top + .45 - center.y, z - .6 - center.z] } } },
    ]);
    if (!result.ok) throw Error(result.error);
    return floor.position;
  }, lift);
  await page.waitForFunction(() => window.__GRAPHYSX__.query({ ids: ["early-finish"] })[0]?.physics?.collider?.effective === "trimesh");
  // Pause in the launch event, before the first gravity step of the free-fall spawn.
  await page.locator('[data-studio-action="test"]').evaluate(button => {
    button.click();
    window.__GRAPHYSX__.pause(true);
  });
  await page.locator('[data-gx-bench-stage="ballz2015-lift-floor"]').waitFor();
  assert.deepEqual(await page.evaluate(() => window.__GRAPHYSX__.rules.status().collected), []);
  await page.click('[data-gx-bench-stage="ballz2015-lift-floor"]');
  await drawStudio(page);
  assert.ok(await page.evaluate(() => {
    const host = window.__GRAPHYSX_HOST__;
    return host.camera.position.distanceTo(host.orbitTarget) > 10;
  }));
  await page.screenshot({ path: path.join(output, "early-lift-start.png") });
  const trace = await page.evaluate(lift => {
    const api = window.__GRAPHYSX__;
    const samples = [];
    for (let frame = 1; frame <= 90; frame++) {
      api.step(1 / 60);
      const run = api.rules.status();
      const [floor, ball] = [lift, "ballz2015-lift-test-driver"].map(id => api.query({ ids: [id] })[0].position);
      samples.push({ frame, floor, ball, collected: run.collected, lap: run.lap });
      if (run.lap) break;
    }
    return samples;
  }, lift);
  const last = trace.at(-1);
  assert.ok(trace.some(sample => sample.collected.includes("early-ring-60") && sample.lap === 0), JSON.stringify(last));
  assert.ok(last.floor[1] > setup[1] + .2 && last.floor[2] < setup[2] - .3, JSON.stringify(last));
  assert.equal(last.lap, 1, JSON.stringify(last));
  assert.deepEqual(last.collected, ["early-ring-60"]);
  assert.ok(Math.abs(last.ball[0]) < .001 && Math.abs(last.ball[2]) < .001);
  await page.waitForFunction(() => document.querySelector(".gx-bz-status")?.textContent.includes("Alpha : "));
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, "early-lift-lap.png") });
  await page.keyboard.press("c");
  await drawStudio(page);
  assert.ok(await page.evaluate(() => {
    const host = window.__GRAPHYSX_HOST__;
    return host.camera.position.distanceTo(host.orbitTarget) < .5;
  }));
  const night = await page.evaluate(() => window.__GRAPHYSX_HOST__.dayNightState);
  assert.equal(night.sky, "clearnight");
  await page.evaluate(() => {
    const api = window.__GRAPHYSX__;
    for (let i = 0; i < 12; i++) api.step(1);
  });
  await drawStudio(page);
  const day = await page.evaluate(() => window.__GRAPHYSX_HOST__.dayNightState);
  assert.equal(day.sky, "skyx");
  assert.ok(day.daylight > night.daylight);
  await page.screenshot({ path: path.join(output, "early-skyx.png") });
  return { setup, trace, night, day };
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
  // Measure the free fall on this visit. The ball passes through two draft rings, so
  // the recording session below needs its own untouched scene from the second entry.
  const observed = await measure();
  check(observed);

  await page.goto(new URL("?app=ring-field&field=draft", base).href);
  await page.locator("[data-ring-early]").waitFor();
  await page.click("[data-ring-early]");
  await ready();
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.state().paused), true);
  assert.deepEqual(await page.evaluate(() => window.__GRAPHYSX__.rules.status().collected), []);

  await page.locator(".gx-archive-workbench--early").waitFor();
  const capture = async (position, index) => {
    const live = await page.evaluate(position => {
      const { api, world } = window.__GRAPHYSX_HOST__;
      const id = "ballz2015-lift-test-driver";
      const result = api.update(id, { transform: { position } });
      if (!result.ok) throw Error(result.error);
      api.step(.05);
      const object = world.getEntityObject(id);
      return object.getWorldPosition(object.position.clone()).toArray();
    }, position);
    if (index === 60) await page.click('[data-archive-action="early-capture"]');
    else await page.keyboard.press("r");
    const marker = (await sceneDocument(page)).entities.find(entity => entity.id === "early-ring-" + index);
    assert.ok(marker, await page.locator(".gx-archive-evidence").textContent());
    assert.ok(marker.tags.includes("recorded-anneau"));
    assert.ok(marker.transform.position.every((value, axis) => Math.abs(value-live[axis]) < 1e-6), JSON.stringify({ marker, live }));
    return marker.transform.position;
  };
  const firstPoint = await capture([6, 2, 3], 60);
  await page.click('[data-archive-action="early-follow"]');
  await page.waitForFunction(() => {
    const host=window.__GRAPHYSX_HOST__,ball=host.world.getEntityObject("ballz2015-lift-test-driver");
    const pose=ball.getWorldPosition(ball.position.clone()),offset=host.camera.position.clone().sub(pose);
    return host.camera.fov===60&&host.orbitTarget.distanceTo(pose)<.005&&Math.hypot(offset.x,offset.y-.3,offset.z-.15)<.005;
  });
  await drawStudio(page); await page.screenshot({ path: path.join(output, "early-ball-chase.png") });
  await page.click('[data-archive-action="early-follow"]');
  const secondPoint = await capture([5, 3.25, 1], 61);
  await page.evaluate(() => window.__GRAPHYSX__.undo());
  assert.equal((await sceneDocument(page)).entities.some(entity => entity.id === "early-ring-61"), false);
  await page.evaluate(() => window.__GRAPHYSX__.redo());
  assert.equal(await page.evaluate(() => window.__GRAPHYSX_HOST__.mode), "editor");
  assert.equal((await sceneDocument(page)).entities.some(entity => entity.id === "early-ring-61"), true);
  const exportXml = async () => {
    const pending = page.waitForEvent("download");
    await page.click('[data-archive-action="early-export"]');
    const download = await pending;
    assert.equal(download.suggestedFilename(), "Anneaux.xml");
    const xml = await fs.readFile(await download.path(), "utf8");
    const draft = JSON.parse(await fs.readFile(new URL("../src/content/ballz-ring-field.json", import.meta.url))).find(source=>source.id==="draft");
    const points = [...xml.matchAll(/<point x="([^"]+)" y="([^"]+)" z="([^"]+)" \/>/g)].map(match=>match.slice(1).map(Number));
    assert.deepEqual(points.slice(0,60), draft.points);
    assert.deepEqual(points.slice(-2), [firstPoint,secondPoint].map(([x,y,z])=>[x,y,-z||0]));
    return xml;
  };
  const authoredXml = await exportXml();
  await fs.writeFile(path.join(output, "Anneaux.xml"), authoredXml);

  await selectStudioObject(page, "early-ref-model");
  await page.getByLabel("Nom de l’objet", { exact: true }).fill("Mon cube Blender");
  await page.getByLabel("Nom de l’objet", { exact: true }).press("Tab");
  const scene = await sceneDocument(page);
  assert.equal(scene.entities.find(entity => entity.id === "early-ref-model").label, "Mon cube Blender");
  assert.equal(scene.entities.filter(entity => entity.tags?.includes("early-collectible") && entity.visible !== false).length, 62);
  const name = "BallZ2015 premier banc";
  await namedSave(page, name);
  assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page, name))), canonicalScene(scene));
  const saved = page.url();
  await context.close();
  await open(saved);
  await ready();
  await page.locator(".gx-archive-workbench--early").waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(scene));
  assert.equal(await exportXml(), authoredXml);
  const cold = await measure();
  check(cold,62);
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, "early-cold.png") });
  const play = await playBench();
  // The previous run hid collected rings in its live world. Start this trial from
  // the saved document, independent of the Studio draft for the last session.
  await page.evaluate(document => {
    const api = window.__GRAPHYSX__;
    api.pause(true);
    const result = api.create(document);
    if (!result.ok) throw Error(result.error);
  }, scene);
  await ready();
  assert.deepEqual(await page.evaluate(() => window.__GRAPHYSX__.rules.status().collected), []);
  const liftLap = await playLiftLap();
  assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page, name))), canonicalScene(scene));
  assert.deepEqual(errors, []);
  await fs.writeFile(path.join(output, "ballz2015-early.json"), JSON.stringify({ passed: true, observed, cold, play, liftLap, capturedRings: [firstPoint,secondPoint], xmlPoints:62, errors }, null, 2));
  console.log("PASS earlier BallZ2015 archive composition, original assets, physics, planets, flight, two entry points and named cold Studio save.");
} catch (error) {
  await page?.screenshot({ path: path.join(output, "early-failure.png") }).catch(() => {});
  await fs.writeFile(path.join(output, "early-failure.json"), JSON.stringify({ error: error.message, errors }, null, 2));
  throw error;
} finally { await context?.close(); }
