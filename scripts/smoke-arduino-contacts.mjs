import { courseFromScene, runArduinoLap, stepCanContactFrame } from "./arduino-lap-replay.mjs";
import { measureResponse, prepareResponse, responseErrors, responses } from "./arduino-response-replay.mjs";
import { canPlatformContacts, checkCanLanding, checkImpact, checkCanSpin, cokeContacts, impacts, measureImpact, prepareImpact } from "./arduino-impact-replay.mjs";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, enterCompleteStudio, namedSave, readStoredScene, sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4274/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/arduino-contacts");
await fs.mkdir(output, { recursive: true });
const profile = await fs.mkdtemp(path.join(output, "arduino-contact-profile-"));
const cokeTape = JSON.parse(await fs.readFile(new URL("./fixtures/arduino-level3-coke-lap.json", import.meta.url)));
const coupledTape = JSON.parse(await fs.readFile(new URL("./fixtures/arduino-coupled-contacts.json", import.meta.url)));
const crowdTape = JSON.parse(await fs.readFile(new URL("./fixtures/arduino-crowd-contacts.json", import.meta.url)));
const rescueTape = JSON.parse(await fs.readFile(new URL("./fixtures/arduino-rescue-newton.json", import.meta.url)));
const errors = [], receipts = [];
let context, page;

async function open(url) {
  context = await launchPersistentSmokeContext(profile, { viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" });
  page = applySmokeTimeout(await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + r.url()); });
  await page.goto(url);
}


async function playLevel2ContactsAndRescue(authored) {
  const prepare = () => {
    const doc = structuredClone(authored);
    const ball = doc.entities.find(entity => entity.id === doc.rules.subjectId);
    const scale = ball.geometry.radius / .3;
    const humans = doc.entities.filter(entity => entity.physics?.material === "human").sort((a, b) => a.id.localeCompare(b.id));
    // Leave the ten authored actors in the game. Keep the actors outside the
    // controlled contact lane away from the falling and rolling witnesses.
    humans.forEach((human, index) => {
      human.transform.position = [0, (30 + index * 2) * scale, 0];
      human.steering.wander.seed = 8681745;
    });
    const native = ([x, y, z]) => [(x - 10) * scale, y * scale, (z - 10) * scale];
    return { doc, ball, humans, scale, native };
  };

  const pair = prepare();
  const witness = crowdTape.impacts.find(entry => entry.layout === "pair" && entry.rolling);
  pair.ball.transform.position = pair.native([7, .3, 5]);
  pair.ball.physics.linearVelocity = [6 * pair.scale, 0, 0];
  pair.ball.physics.angularVelocity = [0, 0, -20];
  witness.starts.forEach((position, i) => { pair.humans[i].transform.position = pair.native(position); });
  const pairIds = pair.humans.slice(0, 2).map(entity => entity.id);
  const crowd = await page.evaluate(({ doc, ids }) => {
    const api = window.__GRAPHYSX__;
    if (!api.load(doc).ok) throw Error("Could not load the contact lane");
    api.pause(true);
    for (let tick = 0; tick < 12; tick++) if (!api.step(1 / 60).ok) throw Error("Contact step failed");
    const bodies = ids.map(id => api.query({ ids: [id] })[0]);
    const status = api.rules.status();
    return {
      velocity: bodies.map(body => body.physics.linearVelocity),
      spin: bodies.map(body => body.physics.angularVelocity),
      count: api.exportDocument().entities.filter(entity => entity.physics?.material === "human").length,
      lap: status.lap, collected: status.collected.length,
    };
  }, { doc: pair.doc, ids: pairIds });
  const expected = witness.samples.find(sample => sample.tick === 12);
  const errors = expected.humans.map((human, index) => ({
    velocity: Math.hypot(...human.velocity.map((v, axis) => v - crowd.velocity[index][axis] / pair.scale)),
    spin: Math.hypot(...human.omega.map((v, axis) => v - crowd.spin[index][axis])),
  }));
  assert.equal(crowd.count, 10);
  assert.equal(crowd.lap, 0);
  assert.equal(crowd.collected, 0);
  assert.ok(errors.every(error => error.velocity < .25 && error.spin < 3.5), JSON.stringify(errors));

  const rescue = prepare();
  const { rules } = rescue.doc;
  const ring = rescue.doc.entities.find(entity => entity.id === "arduino-ring-01");
  const half = rescue.doc.entities.find(entity => entity.id === rules.checkpoints[0].triggerId);
  rescue.ball.transform.position = ring.transform.position;
  rescue.ball.physics.linearVelocity = rescueTape.rescue.velocity.map(n => n * rescue.scale);
  rescue.ball.physics.angularVelocity = rescueTape.rescue.omega;
  const falls = [rescueTape.rescue.start, [-3, .3, 16]].map(rescue.native);
  const rescues = await page.evaluate(({ doc, half, falls }) => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    if (!api.load(doc).ok) throw Error("Could not load the rescue witness");
    api.pause(true);
    const { subjectId, rescue } = doc.rules;
    const read = () => api.query({ ids: [subjectId] })[0];
    const pose = position => world.applyHostPoses([{ id: subjectId, position, quaternion: [0, 0, 0, 1] }]);
    const step = () => { if (!api.step(1 / 60).ok) throw Error("Rescue step failed"); };
    step(); // First ring, as in a normal run.
    pose(half);
    step();
    const before = api.rules.status();
    const catches = [];
    for (const fall of falls) {
      pose(fall);
      const previous = api.rules.status().rescue.completed;
      let starts = 0;
      for (let tick = 1; tick <= 360; tick++) {
        const spinBefore = read().physics.angularVelocity[2];
        step();
        const status = api.rules.status();
        if (!starts && status.rescue.active) starts = tick;
        if (status.rescue.completed > previous) {
          const ball = read();
          catches.push({
            tick, starts, completed: status.rescue.completed, position: ball.position,
            linear: ball.physics.linearVelocity, spinBefore, spin: ball.physics.angularVelocity[2],
            plane: api.query({ ids: [rescue.planeId] })[0].position,
            checkpointIndex: status.checkpointIndex, lap: status.lap, collected: status.collected,
            elapsedSeconds: status.elapsedSeconds,
          });
          break;
        }
      }
    }
    return { before, catches };
  }, { doc: rescue.doc, half: half.transform.position, falls });
  assert.equal(rescues.before.collected.length, 1);
  assert.equal(rescues.before.checkpointIndex, 1);
  assert.equal(rescues.catches.length, 2);
  rescues.catches.forEach((catchInfo, index) => {
    assert.equal(catchInfo.completed, index + 1);
    assert.ok(catchInfo.starts > 0 && catchInfo.tick > catchInfo.starts);
    assert.deepEqual(catchInfo.position, rules.spawn.position);
    assert.deepEqual(catchInfo.linear, [0, 0, 0]);
    assert.ok(Math.abs(catchInfo.spin - catchInfo.spinBefore) < .03 && Math.abs(catchInfo.spin) > 1);
    assert.deepEqual(catchInfo.plane, rules.rescue.takeoff[0]);
    assert.deepEqual(catchInfo.collected, rescues.before.collected);
    assert.equal(catchInfo.checkpointIndex, rescues.before.checkpointIndex);
    assert.equal(catchInfo.lap, rescues.before.lap);
    assert.ok(catchInfo.elapsedSeconds > rescues.before.elapsedSeconds);
  });
  return { crowd: { ...crowd, errors }, rescues };
}

async function play(level, stage) {
  await page.locator(".gx-bz-source-hud").waitFor();
  await page.evaluate(() => {
    window.__GRAPHYSX__.pause(true);
    window.__GRAPHYSX_HOST__.setRenderOnDemand(true);
  });
  const doc = await sceneDocument(page);
  const original = structuredClone(doc);
  const humans = doc.entities.filter(e => e.physics?.material === "human");
  const { subjectId } = doc.rules;
  let result;
  if (level === 2) {
    const human = humans.find(e => e.id === "arduino-human-1");
    const ball = doc.entities.find(e => e.id === subjectId);
    const scale = ball.geometry.radius / .3;
    // A controlled airborne lane above the board, away from the other nine.
    human.steering.wander.seed = 8681745;
    human.transform.position = [scale, 12, .4 * scale];
    ball.transform.position = [0, 12, 0];
    ball.physics.linearVelocity = [6 * scale, 0, 0];
    result = await page.evaluate(({ doc, scale }) => {
      const api = window.__GRAPHYSX__;
      const check = r => { if (!r.ok) throw Error(r.error); };
      check(api.load(doc));
      for (let i = 0; i < 12; i++) check(api.step(1 / 60));
      const body = api.query({ ids: ["arduino-human-1"] })[0].physics;
      return { velocity: body.linearVelocity.map(v => v / scale),
        spin: body.angularVelocity[1], lap: api.rules.status().lap };
    }, { doc, scale });
    Object.assign(result, await playLevel2ContactsAndRescue(original));
  } else {
    const course = courseFromScene(doc);
    // The loose cans already fall on entering play, and rules.reset only
    // returns the player to spawn. Give this recorded comparison the same
    // authored starting board on every machine and after a cold Studio load.
    const cans = doc.entities.filter(entity => entity.id.startsWith("arduino-coke-"));
    assert.equal(cans.length, 10);
    const restored = await page.evaluate(({ document, ids }) => {
      const api = window.__GRAPHYSX__;
      const loaded = api.load(document);
      if (!loaded.ok) throw Error(loaded.error);
      api.pause(true);
      const reset = api.rules.reset();
      if (!reset.ok) throw Error(reset.error);
      return api.query({ ids }).map(({ id, position, physics }) =>
        ({ id, position, velocity: physics.linearVelocity, spin: physics.angularVelocity }));
    }, { document: doc, ids: cans.map(can => can.id) });
    assert.equal(restored.length, cans.length);
    for (const can of cans) {
      const body = restored.find(entity => entity.id === can.id);
      assert.ok(Math.hypot(...body.position.map((n, axis) => n - can.transform.position[axis])) < .002);
      assert.deepEqual(body.velocity, [0, 0, 0]);
      assert.deepEqual(body.spin, [0, 0, 0]);
    }
    // Follow the same waypoints as the native driver, steering from the
    // actual position on the complete board, including the loose cans.
    let thrust = 0;
    const canIds = cans.map(can => can.id);
    const driver = {
      async advance({ heading, held }) {
        thrust = Math.max(0, Math.min(1, thrust + (held ? .1 : -.1)));
        const state = await page.evaluate(stepCanContactFrame, { id: subjectId, canIds, headingDegrees: heading, thrust });
        return { ...state, position: course.toSource(state.position), velocity: state.velocity.map(v => v / course.scale) };
      },
      close() {},
    };
    const { gateTicks, contacts } = await runArduinoLap(driver, course, cokeTape.waypoints);
    const { lap, lastLap, collected, collectibleCount } = await page.evaluate(() => window.__GRAPHYSX__.rules.status());
    result = { gateTicks, contacts, lap, lastLap, rings: collected.length, total: collectibleCount };
  }
  result.count = humans.length;
  receipts.push(Object.assign(result, { level, stage }));
  console.log(stage, level, JSON.stringify(result));
  if (level === 2) {
    assert.equal(result.count, 10);
    assert.equal(result.lap, 0);
    assert.ok(Math.abs(result.spin + 10.871) < .15);
    assert.ok(Math.hypot(result.velocity[0] - 3.626, result.velocity[2] - 3.272) < .1);
  } else {
    assert.equal(result.count, 0);
    assert.equal(result.lap, 1);
    assert.equal(result.gateTicks.length, 3);
    if (stage === "studio-cold") {
      const initial = receipts.find(entry => entry.stage === "game" && entry.level === level);
      assert.deepEqual(result.gateTicks, initial.gateTicks, "Reloading the same board must reproduce all three crossings");
      assert.deepEqual(result.contacts, initial.contacts, "Reloading the same board must reproduce the contact episodes");
    }
    result.gateTicks.forEach((tick, i) => assert.ok(Math.abs(tick - cokeTape.gateTicks[i]) < 60));
    assert.ok(Math.abs(result.contacts.contact - coupledTape.lap.finishContacts.contact) < 60, JSON.stringify(result.contacts));
    assert.ok(Math.abs(result.contacts.supportedImpact - coupledTape.lap.finishContacts.supportedImpact) < 45, JSON.stringify(result.contacts));
    assert.equal(result.total, 20);
    assert.equal(result.rings, 3);
    const percent = Math.fround(Math.fround(result.rings / result.total) * 100);
    assert.ok(Math.abs(result.lastLap.score - percent * 1e8 / Math.round(result.gateTicks[2] * 1000 / 60)) < .001);
    await page.waitForFunction(score => {
      const hud = document.querySelector(".gx-bz-source-hud .gx-bz-status")?.textContent;
      return hud?.includes("Lap : 1") && hud.includes("Score : " + score);
    }, result.lastLap.score.toFixed(2));
    result.hud = await page.locator(".gx-bz-source-hud .gx-bz-status").innerText();
    await page.evaluate(() => window.__GRAPHYSX_HOST__.requestRender());
    await drawStudio(page);
    await page.screenshot({ path: path.join(output, "level3-lap-" + stage + ".png") });
  }
  result.impacts = [];
  for (const name of level === 2 ? ["pair", "triple"] : ["stack", "stack-low"]) {
    const trial = impacts.cases.find(t => t.name === name);
    const replay = await page.evaluate(measureImpact, prepareImpact(original, trial));
    assert.equal(replay.lap, 0);
    result.impacts.push(checkImpact(trial, replay));
  }
  if (level === 3) {
    const trial = cokeContacts.spin.cases.find(t => t.name === "fast-stack-z");
    const replay = await page.evaluate(measureImpact, prepareImpact(original, trial));
    assert.equal(replay.lap, 0);
    result.cokeSpin = checkCanSpin(trial, replay);
    assert.ok(result.cokeSpin.peak > 40);
    console.log(stage, JSON.stringify(result.cokeSpin));
    await page.evaluate(() => window.__GRAPHYSX_HOST__.requestRender());
    await drawStudio(page);
    await page.screenshot({ path: path.join(output, "coke-spin-" + stage + ".png") });
  }
  console.log(stage, result.impacts.map(({ name, firstMotion }) => [name, firstMotion]));
  result.responses = [];
  for (const trial of responses.cases.filter(t => t.level === level)) {
    const setup = prepareResponse(original, trial);
    const replay = await page.evaluate(measureResponse, setup);
    const measured = responseErrors(trial, replay);
    result.responses.push({ name: trial.name, ...measured });
    if (level === 2) {
      measured.reversed.forEach((tick, i) => {
        const contact = trial.response.block[i];
        assert.ok(contact ? tick > 0 && Math.abs(tick - contact) <= 1 : tick === 0);
      });
      // Contact order can differ after reloading a complete world.
      assert.ok(measured.velocity < 2.4 && measured.spin < 9);
    } else {
      assert.ok(measured.heightRms < .9 && measured.lastHeight < 2);
      assert.ok(measured.sleeping > 0 && measured.exited < 10);
    }
    if (trial.name === "wall-6" || trial.name === "drop") {
      await page.evaluate(() => window.__GRAPHYSX_HOST__.requestRender());
      await drawStudio(page);
      await page.screenshot({ path: path.join(output, trial.name + "-" + stage + ".png") });
    }
  }
  console.log(stage, level, JSON.stringify(result.responses));
  if (level === 3) {
    const trial = canPlatformContacts.cases.find(entry => entry.name === "drop-center");
    const setup = prepareImpact(original, trial, true);
    assert.ok(setup.scene.entities.find(entity => entity.id === setup.ids[1]).tags.includes("arduino-newton-can-support"));
    result.canLanding = checkCanLanding(trial, await page.evaluate(measureImpact, setup));
    console.log(stage, JSON.stringify(result.canLanding));
  }
}

try {
  for (const level of [3, 2]) {
    const source = "arduino-level" + level;
    const url = new URL("?app=native-games&profile=" + source + "&intro=0", base).href;
    await open(url);
    await page.locator("[data-ng-play]:enabled").click();
    await play(level, "game");
    await page.goto(url);
    await page.locator("[data-ng-play]:enabled").waitFor();
    await page.click("[data-ng-studio]");
    await enterCompleteStudio(page);
    const inspector = page.locator("[data-gx-game-rules]");
    await inspector.getByLabel("Champ de vision du jeu", { exact: true }).fill("56");
    await inspector.getByRole("button", { name: "Appliquer règles et caméra", exact: true }).click();
    await page.locator(".gx-ed-toolbar").getByRole("button", { name: "Mode simple", exact: true }).click();
    const scene = await sceneDocument(page);
    assert.equal(scene.rules.presentation.camera.fov, 56);
    const name = "ArduinoGUI · " + level + " · contacts";
    await namedSave(page, name);
    const savedUrl = page.url(), stored = JSON.parse(await readStoredScene(page, name));
    assert.deepEqual(canonicalScene(stored), canonicalScene(scene));
    await context.close();
    await open(savedUrl);
    await page.locator(".gx-studio-simple:not([hidden])").waitFor();
    await page.waitForFunction(id => window.__GRAPHYSX__?.exportDocument().rules?.presentation?.sourceId === id, source);
    assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(scene));
    await page.click("[data-studio-action=test]");
    await play(level, "studio-cold");
    await context.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await fs.writeFile(path.join(output, "arduino-contacts.json"), JSON.stringify({ receipts, errors }, null, 2));
  await context?.close();
}
