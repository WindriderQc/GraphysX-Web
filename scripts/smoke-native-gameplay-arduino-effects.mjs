import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { drawStudio, namedSave, readStoredScene, sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4274/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/arduino-effects");
await mkdir(output, { recursive: true });
const profile = await mkdtemp(path.join(output, "browser-"));
const errors = [];
const viewport = { width: 1120, height: 780 };
const newContext = dir => launchPersistentSmokeContext(dir, { viewport, reducedMotion: "reduce" });
const sourceUrl = id => new URL(`?app=native-games&profile=arduino-level${id}&intro=0`, base).href;
const application = page => page.evaluate(() => JSON.parse(window.render_game_to_text()).application);
const authoredHumans = document => document.entities.filter(entity => /^arduino-human-\d+$/.test(entity.id))
  .map(entity => ({ id: entity.id, position: entity.transform.position, wander: entity.steering?.wander }))
  .sort((a, b) => a.id.localeCompare(b.id));
const liveHumans = page => page.evaluate(() => window.__GRAPHYSX__.query({}).filter(entity => /^arduino-human-\d+$/.test(entity.id))
  .map(entity => ({ id: entity.id, position: entity.position, heading: entity.steering?.headingDegrees }))
  .sort((a, b) => a.id.localeCompare(b.id)));
const horizontalDistance = (a, b) => Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]);
const freeze = page => page.evaluate(() => {
  window.__GRAPHYSX__.pause(true);
  window.__GRAPHYSX_HOST__.setRenderOnDemand(true);
});

async function addPage(context) {
  const page = applySmokeTimeout(await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("response", response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  return page;
}

async function openLevel(page, level) {
  await page.goto(sourceUrl(level));
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text?.() ?? "{}").application?.ready);
  await freeze(page);
}

async function inspectMaterials(page, level, capture = true, archivedNormal = null) {
  const floorIds = ["ballz-floor", "ballz-floor", "archive-level3-floor"];
  const floorNormals = ["Alien01_B_normal.bmp", null, "Alien02_normal.bmp"];
  const wallDiffuse = ["twoway.jpg", "Wood03_diff.bmp", "twoway.jpg"];
  const expect = {
    floorId: floorIds[level - 1], floorNormal: floorNormals[level - 1],
    wallTag: level === 3 ? "platform" : "wall", diffuse: wallDiffuse[level - 1],
    wallNormal: level === 2 ? "Wood03_normal.bmp" : archivedNormal,
  };
  await page.waitForFunction(({ floorId, floorNormal, wallTag, wallNormal }) => {
    const { world } = window.__GRAPHYSX_HOST__;
    const floor = world.getEntityObject(floorId)?.material;
    const walls = window.__GRAPHYSX__.query({}).filter(entity => entity.tags.includes(wallTag));
    return floor?.map?.image?.width > 0 && (!floorNormal || floor.normalMap?.image?.width > 0)
      && walls.length > 0 && walls.every(({ id }) => {
        const material = world.getEntityObject(id)?.material;
        const normal = material?.normalMap;
        const matchesNormal = wallNormal
          ? normal?.image?.width > 0 && normal.image.src.split("/").pop() === wallNormal
          : !normal;
        return material?.map?.image?.width > 0 && matchesNormal;
      });
  }, expect);
  const actual = await page.evaluate(({ floorId, wallTag }) => {
    const { world } = window.__GRAPHYSX_HOST__;
    const entities = window.__GRAPHYSX__.query({});
    const material = id => world.getEntityObject(id).material;
    const filename = map => map?.image?.src?.split("/").pop() ?? null;
    const floor = material(floorId);
    const walls = entities.filter(entity => entity.tags.includes(wallTag));
    return {
      floorRepeat: floor.map.repeat.toArray(), floorNormal: filename(floor.normalMap),
      floorNormalRepeat: floor.normalMap?.repeat.toArray() ?? null,
      wallDiffuse: [...new Set(walls.map(({ id }) => filename(material(id).map)))],
      wallNormal: [...new Set(walls.map(({ id }) => filename(material(id).normalMap)))],
      wallEdgeRadii: [...new Set(walls.map(wall => wall.physics?.boxEdgeRadius ?? 0))].sort((a, b) => a - b),
      walls: walls.length,
      lights: entities.filter(entity => /^arduino-point-[12]$/.test(entity.id)).map(({ id }) => {
        const light = world.getEntityObject(id).children.find(child => child.isPointLight);
        return { distance: light.distance, decay: light.decay, intensity: light.intensity };
      }),
      posts: entities.filter(entity => entity.tags.includes("post") || entity.tags.includes("gate-post"))
        .map(({ id }) => material(id).color.getHexString()).sort(),
    };
  }, expect);
  assert.deepEqual(actual.floorRepeat, [6, 6]);
  assert.equal(actual.floorNormal, expect.floorNormal);
  assert.deepEqual(actual.floorNormalRepeat, expect.floorNormal ? [6, 6] : null);
  assert.deepEqual(actual.wallDiffuse, [expect.diffuse]);
  assert.deepEqual(actual.wallNormal, [expect.wallNormal]);
  assert.deepEqual(actual.wallEdgeRadii, [[2.4 / 1024, 2.4 * .00121], [2.4 * .001225], [.0017]][level - 1]);
  if (level === 3) assert.equal(actual.walls, 178);
  assert.deepEqual(actual.posts, ["0000ff", "0000ff", "ff0000", "ff0000"]);
  const range = level === 3 ? 40 : 96;
  assert.deepEqual(actual.lights, Array.from({ length: 2 }, () => ({ distance: range, decay: 0, intensity: .0052 })));
  if (capture) {
    await page.evaluate(() => window.__GRAPHYSX_HOST__.requestRender());
    await drawStudio(page);
    await page.screenshot({ path: path.join(output, archivedNormal ? `level${level}-${archivedNormal}.png` : `level${level}-materials.png`) });
  }
  return actual;
}

async function play(page) {
  await page.click("[data-ng-play]");
  await freeze(page);
  await page.locator(".gx-bz-source-hud").waitFor();
}

async function verifyMouseDrive(page) {
  const start = [-18, .74, 1.2];
  await page.evaluate(start => {
    const host = window.__GRAPHYSX_HOST__, api = window.__GRAPHYSX__;
    const id = api.rules.get().subjectId;
    host.world.applyHostPoses([{ id, position: start, quaternion: [0, 0, 0, 1] }]);
    host.setRenderOnDemand(false);
  }, start);
  // Wait for the following camera to settle on the staged player before
  // projecting a ground point for the real pointer input.
  await page.waitForFunction(() => window.__GRAPHYSX_HOST__.camera.position.x < -30);
  const { x, y } = await page.evaluate(() => {
    const host = window.__GRAPHYSX_HOST__, api = window.__GRAPHYSX__;
    const id = api.rules.get().subjectId;
    host.camera.updateMatrixWorld();
    const target = host.world.getEntityObject(id).position.clone().set(-18, 0, 7).project(host.camera);
    const { left, top, width, height } = host.renderer.domElement.getBoundingClientRect();
    const samples = [];
    const stop = host.subscribeFrame(() => samples.push(api.query({ ids: [id] })[0].steering.thrust));
    window.__arduinoMouseSmoke = { samples, stop };
    api.pause(false);
    return { x: left + (target.x + 1) * width / 2, y: top + (1 - target.y) * height / 2 };
  });
  const ball = () => page.evaluate(() => {
    const api = window.__GRAPHYSX__;
    return api.query({ ids: [api.rules.get().subjectId] })[0];
  });
  await page.mouse.move(x, y);
  assert.equal((await ball()).steering.thrust, 0);
  assert.ok(Math.abs(Math.abs((await ball()).steering.headingDegrees) - 180) < 8, "Mouse aim uses the ground point");
  await page.mouse.down();
  await page.waitForFunction(start => {
    const api = window.__GRAPHYSX__;
    const subject = api.query({ ids: [api.rules.get().subjectId] })[0];
    return subject.steering.thrust >= .99 && subject.position[2] - start[2] > .04;
  }, start);
  const full = await ball();
  // Release over the HUD. Canvas capture must still deliver the release.
  await page.mouse.move(550, 34);
  await page.mouse.up();
  await page.waitForFunction(() => {
    const api = window.__GRAPHYSX__;
    return api.query({ ids: [api.rules.get().subjectId] })[0].steering.thrust === 0;
  });
  const throttle = await page.evaluate(() => {
    const { samples, stop } = window.__arduinoMouseSmoke;
    stop(); delete window.__arduinoMouseSmoke;
    return samples;
  });
  const peak = throttle.findIndex(value => value >= .99);
  assert.ok(peak > 0 && throttle.slice(0, peak).some(value => value > 0 && value < .95), "Throttle ramps up");
  assert.ok(throttle.slice(peak + 1).some(value => value > 0 && value < .95), `Throttle ramps down on release, got ${throttle.slice(-24)}`);

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForFunction(() => {
    const api = window.__GRAPHYSX__;
    return api.query({ ids: [api.rules.get().subjectId] })[0].steering.thrust > .2;
  });
  await page.keyboard.press("Escape");
  assert.equal((await ball()).steering.thrust, 0, "Pause cuts the drive immediately");
  await page.mouse.up();
  await page.locator('[data-gx-pause-action="resume"]').click();
  await drawStudio(page);
  assert.equal((await ball()).steering.thrust, 0, "Resume requires another click");
  await freeze(page);
  await page.screenshot({ path: path.join(output, "level2-source-mouse.png") });
  await page.keyboard.press("KeyC");
  await page.getByText(/Caméra libre · flèches/).waitFor();
  const camera = () => page.evaluate(() => window.__GRAPHYSX_HOST__.camera.position.toArray());
  const beforeOrbit = await camera();
  await page.mouse.move(580, 410);
  await page.mouse.down();
  await page.mouse.move(615, 425, { steps: 4 });
  await page.mouse.up();
  assert.notDeepEqual(await camera(), beforeOrbit, "Free camera drag still orbits");
  assert.equal((await ball()).steering.thrust, 0, "Orbit drag does not drive");
  return { droveTowardsPointer: full.position[2] - start[2], rampUp: true, rampDown: true, releasedOverHud: true, pauseClearsDrive: true, cameraDragIsNeutral: true };
}

async function step(page, seconds) {
  assert.equal((await page.evaluate(seconds => window.__GRAPHYSX__.step(seconds), seconds)).ok, true);
}

async function cross(page, targets, options = {}) {
  return page.evaluate(({ targets, options }) => {
    const api = window.__GRAPHYSX__, { world } = window.__GRAPHYSX_HOST__, rules = api.rules.get();
    const visitor = options.visitor ?? rules.subjectId;
    const move = position => {
      world.applyHostPoses([{ id: visitor, position, quaternion: [0, 0, 0, 1] }]);
      api.step(.05);
    };
    if (options.wait) api.step(options.wait);
    for (const target of targets) {
      const id = target === "finish" ? rules.finish.triggerId
        : target === "half" ? rules.checkpoints[0].triggerId : target;
      move([250, 20, 250]);
      move(api.query({ ids: [id] })[0].position);
    }
    return api.rules.status();
  }, { targets, options });
}

const ring1 = "arduino-ring-01", ring2 = "arduino-ring-02", ring3 = "arduino-ring-03";
const samples = page => page.evaluate(() => {
  const { world } = window.__GRAPHYSX_HOST__;
  const groups = world.group.children.filter(object => object.name.startsWith("ArduinoGUI "));
  return groups.map(object => {
    const mesh = object.children[0], geo = mesh.geometry;
    return {
      name: object.name, origin: object.position.toArray(), count: geo.instanceCount,
      offsets: Array.from(geo.getAttribute("aOffset").array.slice(0, geo.instanceCount * 3)),
      sizes: Array.from(geo.getAttribute("aSize").array.slice(0, geo.instanceCount)),
      color: Array.from(geo.getAttribute("aColor").array.slice(0, 3)),
      texture: mesh.material.uniforms.uMap.value.image?.width ?? 0,
    };
  });
});
const smoke = systems => systems.filter(system => system.name.includes("smoke"));
const pickup = systems => systems.find(system => system.name.includes("pickup"));
const waitRecord = (page, score) => page.waitForFunction(score => {
  const record = JSON.parse(window.render_game_to_text?.() ?? "{}").application?.record;
  return record?.status === "saved" && record.score === score;
}, score);

async function captureEffect(page, target, name, effect) {
  await page.evaluate(({ target, effect }) => {
    const host = window.__GRAPHYSX_HOST__;
    const object = host.world.getEntityObject(target);
    const [x, y, z] = object.getWorldPosition(object.position.clone()).toArray();
    host.frameView([x + 5, y + 4.2, z + 7], [x + .5, y + (effect === "smoke" ? 1.8 : .2), z], 0);
  }, { target, effect });
  const shot = async visible => {
    await page.evaluate(({ effect, visible }) => {
      const host = window.__GRAPHYSX_HOST__;
      for (const group of host.world.group.children) {
        if (group.name.startsWith("ArduinoGUI " + effect)) group.visible = visible;
      }
      host.requestRender();
    }, { effect, visible });
    await drawStudio(page);
    return page.screenshot(visible ? { path: path.join(output, name + ".png") } : {});
  };
  const without = await shot(false), withEffect = await shot(true);
  const changed = await page.evaluate(async ({ without, withEffect, effect }) => {
    const decode = async encoded => {
      const image = new Image();
      image.src = "data:image/png;base64," + encoded;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, image.width, image.height);
    };
    const [a, b] = await Promise.all([decode(without), decode(withEffect)]);
    let pixels = 0;
    for (let y = .22 * b.height | 0; y < .8 * b.height; y++) {
      for (let x = .25 * b.width | 0; x < .75 * b.width; x++) {
        const i = (y * b.width + x) * 4;
        if (effect === "pickup") {
          if (b.data[i] - b.data[i + 1] > a.data[i] - a.data[i + 1] + 8) pixels++;
        } else if (Math.abs(b.data[i] - a.data[i]) + Math.abs(b.data[i + 1] - a.data[i + 1]) + Math.abs(b.data[i + 2] - a.data[i + 2]) > 18) pixels++;
      }
    }
    return pixels;
  }, { without: without.toString("base64"), withEffect: withEffect.toString("base64"), effect });
  assert.ok(changed > 20, `The ${effect} changes actual pixels near ${target}, found ${changed}`);
  return changed;
}

let context;
try {
  context = await newContext(profile);
  let page = await addPage(context);
  await openLevel(page, 2);
  const level2Materials = await inspectMaterials(page, 2);
  assert.equal((await application(page)).record.score, null);
  assert.match(await page.locator("[data-ng-record]").innerText(), /Record local.*—/);
  const initialAuthored = authoredHumans(await sceneDocument(page));
  assert.equal(initialAuthored.length, 10);
  assert.ok(initialAuthored.every(actor => actor.wander?.turnEveryTicks === 21 && actor.wander.maxTurnDegrees === 40));
  await play(page);
  const atStart = await liveHumans(page);
  await step(page, .65);
  const inMotion = await liveHumans(page);
  const movedHumans = inMotion.filter((actor, index) => horizontalDistance(actor, atStart[index]) > .1).length;
  const changedHeadings = inMotion.filter((actor, index) => actor.heading !== atStart[index].heading).length;
  assert.ok(movedHumans >= 8, `At least eight unconstrained humans should travel during the opening: ${movedHumans}`);
  assert.equal(changedHeadings, 10, "Autonomous headings should turn while the ball waits");
  await page.waitForFunction(() => window.__GRAPHYSX_HOST__.world.group.children.some(o =>
    o.name.startsWith("ArduinoGUI smoke") && o.children[0].material.uniforms.uMap.value.image?.width === 108));
  const initial = smoke(await samples(page));
  assert.equal(initial.length, 10);
  assert.ok(initial.every(system => system.count >= 4 && system.count <= 10 && system.color.every(c => c === 1)));
  assert.equal(pickup(await samples(page)), undefined, "No red particles before collecting");
  await page.keyboard.press("KeyC");
  await page.evaluate(() => {
    const host = window.__GRAPHYSX_HOST__;
    host.frameView([28, 38, 30], [0, 0, 0], 0);
    host.requestRender();
  });
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, "level2-wander.png") });
  const smokePixels = await captureEffect(page, "arduino-human-1", "level2-smoke", "smoke");
  assert.deepEqual(smoke(await samples(page)), initial, "Paused frames do not advance the plume");
  assert.deepEqual(await liveHumans(page), inMotion, "Paused render frames keep the actors in place");

  const actor = await page.evaluate(() => {
    const id = "arduino-human-1", api = window.__GRAPHYSX__, host = window.__GRAPHYSX_HOST__;
    const current = api.query({ ids: [id] })[0], position = [...current.position];
    position[0] += 2.4;
    const body = host.world.getEntityObject(id);
    const system = host.world.group.children.find(o => o.name === "ArduinoGUI smoke · " + body.name);
    const geometry = system.children[0].geometry, count = geometry.instanceCount;
    host.world.applyHostPoses([{ id, position, quaternion: [0, 0, 0, 1] }]);
    for (let i = 0; i < 8 && geometry.instanceCount === count; i++) api.step(1 / 60);
    return { current: api.query({ ids: [id] })[0].position, radius: current.geometry.radius, system: system.name };
  });
  const old = initial.find(system => system.name === actor.system);
  const moved = smoke(await samples(page)).find(system => system.name === actor.system);
  assert.ok(moved.count > old.count);
  assert.ok(Math.abs(moved.offsets[0] - old.offsets[0]) < 1, "Previously born smoke stays in scene space");
  assert.ok(Math.abs(moved.offsets.at(-3) - actor.current[0]) < .25, JSON.stringify({ newborn: moved.offsets.slice(-3), actor }));
  assert.ok(Math.abs(moved.offsets.at(-2) - actor.current[1] - actor.radius * 4) < .25, JSON.stringify({ newborn: moved.offsets.slice(-3), actor }));

  assert.equal((await cross(page, [ring1], { visitor: "arduino-coke-10" })).collected.length, 0);
  assert.equal(pickup(await samples(page)), undefined);
  assert.equal((await cross(page, [ring1])).collected.length, 1);
  await step(page, .68);
  const firstBurst = pickup(await samples(page));
  assert.ok(firstBurst.count >= 5 && firstBurst.count <= 9);
  assert.deepEqual(firstBurst.color, [1, 0, 0]);
  const pickupPixels = await captureEffect(page, ring1, "level2-pickup", "pickup");
  await cross(page, [ring1]);
  assert.deepEqual(pickup(await samples(page)).origin, firstBurst.origin, "A hidden pickup cannot restart the burst");
  assert.equal((await cross(page, [ring2])).collected.length, 2);
  const secondRing = await page.evaluate(id => window.__GRAPHYSX__.query({ ids: [id] })[0].position, ring2);
  let burst = pickup(await samples(page));
  assert.equal(burst.count, 0, "Second pickup replaces the first emitter run");
  burst.origin.forEach((value, axis) => assert.ok(Math.abs(value - secondRing[axis]) < .01));
  await step(page, 1.75);
  assert.equal(pickup(await samples(page)).count, 16);
  await step(page, 2);
  assert.equal(pickup(await samples(page)).count, 0, "One-shot particles die with no loop");
  assert.equal((await cross(page, ["finish"])).lap, 0, "Finish without the halfway gate remains invalid");
  assert.equal((await application(page)).record.score, null);
  const lap = await cross(page, ["half", "finish"]);
  assert.equal(lap.lap, 1);
  const best = Math.fround(lap.lastLap.score);
  await waitRecord(page, best);
  await page.waitForFunction(score => document.querySelector(".gx-bz-status")?.textContent.includes("Record local : " + score), best.toFixed(2));
  const slower = await cross(page, ["half", "finish"], { wait: 20 });
  assert.ok(slower.lastLap.score < best);
  await waitRecord(page, best);

  const restartEvidence = await page.evaluate(() => ({
    authored: JSON.parse(window.render_game_to_text()).application?.authored,
    mutations: window.__GRAPHYSX__.events().events.filter(e => e.type === "entity.updated").slice(-8),
  }));
  assert.equal(restartEvidence.authored, false, JSON.stringify(restartEvidence));
  await page.click(".gx-bz-pause-toggle");
  await page.click('[data-gx-pause-action="restart"]');
  await page.waitForFunction(() => {
    const state = JSON.parse(window.render_game_to_text()).application;
    return state?.phase === "menu" && state.ready;
  });
  const restarted = await application(page);
  assert.equal(restarted.run.collected.length, 0, JSON.stringify(restarted));
  assert.deepEqual(await samples(page), []);
  const newHumans = authoredHumans(await sceneDocument(page));
  assert.notDeepEqual(newHumans.map(actor => actor.position), initialAuthored.map(actor => actor.position));
  assert.notDeepEqual(newHumans.map(actor => actor.wander.seed), initialAuthored.map(actor => actor.wander.seed));
  assert.match(await page.locator("[data-ng-record]").innerText(), /Record local.*\d/);
  await page.click("[data-ng-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await namedSave(page, "BallZ ArduinoGUI Level 2");
  const savedUrl = page.url(), stored = await readStoredScene(page, "BallZ ArduinoGUI Level 2");

  await context.close();
  context = await newContext(profile);
  page = await addPage(context);
  await page.goto(savedUrl);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(() => window.__GRAPHYSX__?.exportDocument().rules?.presentation?.sourceId === "arduino-level2");
  assert.equal(await readStoredScene(page, "BallZ ArduinoGUI Level 2"), stored);
  assert.equal((await sceneDocument(page)).entities.filter(e => e.billboardCycle === "tv3d-fire").length, 10);
  assert.deepEqual(authoredHumans(await sceneDocument(page)), authoredHumans(JSON.parse(stored)));
  assert.deepEqual(await inspectMaterials(page, 2, false), level2Materials);
  await page.click("[data-studio-action=test]");
  await page.locator(".gx-bz-source-hud").waitFor();
  await freeze(page);
  const coldStart = await liveHumans(page);
  await step(page, .4);
  assert.equal(smoke(await samples(page)).length, 10);
  const coldMotion = await liveHumans(page);
  assert.ok(coldMotion.filter((actor, index) => horizontalDistance(actor, coldStart[index]) > .06).length >= 8);
  assert.ok(coldMotion.some((actor, index) => actor.heading !== coldStart[index].heading));
  await cross(page, [ring3]);
  await step(page, .35);
  assert.ok(pickup(await samples(page)).count > 0);
  await page.waitForFunction(score => document.querySelector(".gx-bz-status")?.textContent.includes("Record local : " + score), best.toFixed(2));

  const mouseDrive = await verifyMouseDrive(page);
  await openLevel(page, 1);
  const level1Materials = await inspectMaterials(page, 1);
  assert.equal((await application(page)).record.score, null);
  await play(page);
  const secondTab = await addPage(context);
  await openLevel(secondTab, 1);
  await play(secondTab);
  const [a, b] = await Promise.all([
    cross(page, [ring1, "half", "finish"], { wait: 2 }),
    cross(secondTab, [ring1, "half", "finish"], { wait: 8 }),
  ]);
  assert.ok(a.lastLap.score > b.lastLap.score);
  await waitRecord(page, Math.fround(a.lastLap.score));
  await openLevel(secondTab, 1);
  await waitRecord(secondTab, Math.fround(a.lastLap.score));
  await secondTab.close();
  await openLevel(page, 3);
  const level3Materials = await inspectMaterials(page, 3);
  assert.equal((await application(page)).record.score, null);
  await play(page);
  const thirdLap = await cross(page, [ring1, "half", "finish"], { wait: 4 });
  const thirdBest = Math.fround(thirdLap.lastLap.score);
  await waitRecord(page, thirdBest);
  await page.reload();
  await waitRecord(page, thirdBest);
  await freeze(page);
  const metal03 = [];
  for (const variant of ["a", "b", "c"]) {
    await page.selectOption("[data-ng-metal03]", "arduino-metal03-normal-" + variant);
    metal03.push(await inspectMaterials(page, 3, variant === "c", `Metal03_${variant.toUpperCase()}_normal.bmp`));
  }
  await page.selectOption("[data-ng-metal03]", "");
  assert.deepEqual(await inspectMaterials(page, 3, false), level3Materials);
  await page.selectOption("[data-ng-metal03]", "arduino-metal03-normal-b");
  await page.click("[data-ng-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await namedSave(page, "BallZ ArduinoGUI Metal03 B");
  const metal03Saved = JSON.parse(await readStoredScene(page, "BallZ ArduinoGUI Metal03 B"));
  const savedLights = metal03Saved.entities.filter(entity => /^arduino-point-[12]$/.test(entity.id));
  assert.equal(savedLights.length, 2);
  assert.ok(savedLights.every(light => light.decay === 0 && light.distance === 40));
  const metal03Walls = metal03Saved.entities.filter(entity => entity.tags?.includes("arduino-level3-metal03-wall"));
  assert.equal(metal03Walls.length, level3Materials.walls);
  assert.ok(metal03Walls.every(entity => entity.material.normalTexture.id === "arduino-metal03-normal-b"));
  await page.reload();
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(() => window.__GRAPHYSX__?.exportDocument().rules?.presentation?.sourceId === "arduino-level3");
  assert.deepEqual(await inspectMaterials(page, 3, false, "Metal03_B_normal.bmp"), metal03[1]);
  await openLevel(page, 3);
  await page.selectOption("[data-ng-profile]", "arduino-level2");
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).application?.selected === "arduino-level2");
  await waitRecord(page, best);

  const unavailable = await addPage(context);
  await unavailable.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, ...args) {
      if (name === "graphysx.arduino-records.v1") throw new DOMException("Test storage denial", "SecurityError");
      return open.call(this, name, ...args);
    };
  });
  await openLevel(unavailable, 3);
  await play(unavailable);
  const fallback = await cross(unavailable, [ring1, "half", "finish"], { wait: 5 });
  assert.equal(fallback.lap, 1);
  await unavailable.waitForFunction(() => document.querySelector(".gx-bz-status")?.textContent.includes("stockage indisponible"));
  assert.equal((await application(unavailable)).record.status, "session");

  assert.deepEqual(errors, []);
  await writeFile(path.join(output, "arduino-effects.json"), JSON.stringify({
    passed: true, base, smokePixels, pickupPixels, level2Best: best,
    allLevels: [Math.fround(a.lastLap.score), best, thirdBest],
    materials: [level1Materials, level2Materials, level3Materials], metal03, mouseDrive,
    movement: { actors: inMotion.length, movedHumans, changedHeadings, savedWanderControllers: true },
    checks: ["source materials in play and cold Studio", "random respawn", "dynamic wander", "pause", "world-space smoke", "player-only pickup", "one-shot reset and decay", "ordered lap",
      "restart", "cold Studio", "two-tab transaction", "independent levels", "storage denial"],
    errors,
  }, null, 2));
  console.log("PASS ArduinoGUI source materials, wandering, effects, durable records and cold Studio reopen");
} finally {
  await context?.close();
}
