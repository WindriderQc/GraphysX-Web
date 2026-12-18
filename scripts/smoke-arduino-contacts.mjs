import { courseFromScene, runArduinoLap } from "./arduino-lap-replay.mjs";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, enterCompleteStudio, namedSave, readStoredScene, sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4274/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/arduino-contacts");
await fs.mkdir(output, { recursive: true });
const profile = await fs.mkdtemp(path.join(output, "arduino-contact-profile-"));
const tape = JSON.parse(await fs.readFile(new URL("./fixtures/arduino-level3-lap.json", import.meta.url)));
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

async function play(level, stage) {
  await page.locator(".gx-bz-source-hud").waitFor();
  await page.evaluate(() => {
    window.__GRAPHYSX__.pause(true);
    window.__GRAPHYSX_HOST__.setRenderOnDemand(true);
  });
  const doc = await sceneDocument(page);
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
  } else {
    const course = courseFromScene(doc);
    assert.ok(await page.evaluate(() => window.__GRAPHYSX__.rules.reset().ok));
    // Follow the same waypoints as the native driver, steering from the
    // actual position on the complete board, including the loose cans.
    let thrust = 0;
    const driver = {
      async advance({ heading, held }) {
        thrust = Math.max(0, Math.min(1, thrust + (held ? .1 : -.1)));
        const state = await page.evaluate(({ id, headingDegrees, thrust }) => {
          const { api, world } = window.__GRAPHYSX_HOST__;
          if (!api.steerLive(id, { headingDegrees, thrust, turn: 0 }).ok || !api.step(1 / 60).ok) throw Error("Drive failed");
          return { position: world.getEntityObject(id).position.toArray(), velocity: api.query({ ids: [id] })[0].physics.linearVelocity };
        }, { id: subjectId, headingDegrees: heading, thrust });
        return { position: course.toSource(state.position), velocity: state.velocity.map(v => v / course.scale) };
      },
      close() {},
    };
    const { gateTicks } = await runArduinoLap(driver, course, tape.waypoints);
    const { lap, lastLap, collected, collectibleCount } = await page.evaluate(() => window.__GRAPHYSX__.rules.status());
    result = { gateTicks, lap, lastLap, rings: collected.length, total: collectibleCount };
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
    result.gateTicks.forEach((tick, i) => assert.ok(Math.abs(tick - tape.gateTicks[i]) < 60));
    assert.equal(result.total, 20);
    assert.equal(result.rings, 3);
    const percent = Math.fround(Math.fround(result.rings / result.total) * 100);
    assert.ok(Math.abs(result.lastLap.score - percent * 1e8 / Math.round(result.gateTicks[2] * 1000 / 60)) < .001);
    await page.waitForFunction(score => {
      const hud = document.querySelector(".gx-bz-source-hud .gx-bz-status")?.textContent;
      return hud?.includes("Lap : 1") && hud.includes("Score : " + score);
    }, result.lastLap.score.toFixed(2));
    result.hud = await page.locator(".gx-bz-source-hud .gx-bz-status").innerText();
    await drawStudio(page);
    await page.screenshot({ path: path.join(output, "level3-lap-" + stage + ".png") });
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
