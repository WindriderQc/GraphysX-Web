import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, namedSave, readStoredScene, sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS || "output/playwright/scene3d-race-options");
await mkdir(output, { recursive: true });
const profile = await mkdtemp(path.join(output, "scene3d-race-profile-"));
const errors = [];
let context;

async function openBrowser(viewport) {
  context = await launchPersistentSmokeContext(profile, { viewport, reducedMotion: "reduce" });
  const page = applySmokeTimeout(context.pages()[0] ?? await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => { if (response.status() >= 400) errors.push(response.status() + " " + response.url()); });
  return page;
}

try {
  let page = await openBrowser({ width: 1280, height: 820 });
  await page.goto(new URL("?app=native-games&profile=scene3d-suzanne1&intro=0", base).href);
  const picker = page.locator("[data-ng-race-option]");
  await picker.waitFor();
  const waitForPicker = () => page.waitForFunction(() => !document.querySelector("[data-ng-race-option]").disabled);
  const chooseRace = async choice => {
    await picker.selectOption(choice);
    await waitForPicker();
    assert.equal(await picker.inputValue(), choice);
  };
  const rules = () => page.evaluate(() => window.__GRAPHYSX__.rules.get());
  const run = () => page.evaluate(() => window.__GRAPHYSX__.rules.status());
  // Approach actual trigger volumes through the same world/Rapier step used in play.
  const cross = (ids, lift = 0) => page.evaluate(({ ids, lift }) => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    const subject = api.rules.get().subjectId;
    api.pause(true);
    for (const id of ids) {
      const [x, y, z] = api.query({ ids: [id] })[0].position;
      for (const position of [[x + 200, y + 30, z + 200], [x, y + lift, z]]) {
        if (world.applyHostPoses([{ id: subject, position, quaternion: [0, 0, 0, 1] }]) !== 1) {
          throw Error("Unable to place the live ball at " + id);
        }
        const result = api.step(1 / 60);
        if (!result.ok) throw Error(result.error);
      }
    }
    return api.rules.status();
  }, { ids, lift });
  const returnFromResults = async () => {
    await page.locator(".gx-bz-win").getByRole("button", { name: "Menu principal", exact: true }).click();
    await waitForPicker();
  };

  await waitForPicker();
  assert.equal((await rules()).collectibles.targetCount, 2);
  await chooseRace("rings");
  assert.equal((await rules()).completion, "collectibles");
  assert.equal((await rules()).collectibles.targetCount, undefined);
  const inventory = await run();
  assert.ok(inventory.collectibleTarget > 2);
  assert.equal(inventory.collectibleTarget, inventory.collectibleCount);
  const play = page.getByRole("button", { name: "Jouer ce défi", exact: true });
  await play.click();
  const rings = await cross(inventory.collectibleIds);
  assert.equal(rings.collected.length, inventory.collectibleCount);
  assert.equal(rings.phase, "complete");
  await returnFromResults();
  await chooseRace("laps");
  assert.equal((await rules()).completion, "goals");
  assert.equal((await run()).laps, 10);
  const lapRules = await rules();
  assert.equal(lapRules.collectibles.requiredToFinish, false);
  const halfway = lapRules.checkpoints[0].triggerId, finish = lapRules.finish.triggerId;
  await play.click();
  assert.equal((await cross([finish], 1)).lap, 0);
  const ninth = await cross(Array.from({ length: 9 }, () => [halfway, finish]).flat(), 1);
  assert.equal(ninth.lap, 9);
  assert.equal(ninth.phase, "running");
  const tenth = await cross([halfway, finish], 1);
  assert.equal(tenth.lap, 10);
  assert.equal(tenth.phase, "complete");
  await returnFromResults();
  await chooseRace("timed");
  assert.equal((await rules()).completion, "manual");
  assert.equal((await rules()).timer.limitSeconds, 300);
  await play.click();
  const timedRing = (await run()).collectibleIds[0];
  assert.deepEqual((await cross([timedRing])).collected, [timedRing]);
  await page.evaluate(() => {
    const { api } = window.__GRAPHYSX_HOST__;
    api.pause(true);
    for (let interval = 0; interval < 10; interval++) api.step(30);
    if (api.rules.status().phase === "running") api.step(1 / 60);
  });
  await page.locator("[data-ng-notice]").filter({ hasText: "Temps écoulé · 1 /" }).waitFor();
  assert.equal((await run()).phase, "expired");
  assert.ok((await run()).elapsedSeconds >= 300);
  await play.click();
  await page.waitForFunction(() => document.documentElement.dataset.gxMode === "play"
    && !window.__GRAPHYSX__.state().paused
    && window.__GRAPHYSX__.rules.status()?.phase === "running");
  assert.deepEqual((await run()).collected, []);
  await page.click("[data-ng-menu]");
  await chooseRace("laps");
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, "scene3d-select-race.png") });
  await page.click("[data-ng-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const authored = canonicalScene(await sceneDocument(page));
  assert.equal(authored.rules.laps, 10);
  const savedName = "Suzanne · dix tours QA";
  await namedSave(page, savedName);
  const savedRaw = await readStoredScene(page, savedName);
  assert.deepEqual(canonicalScene(JSON.parse(savedRaw)), authored);
  const studioUrl = page.url();
  await context.close();
  context = undefined;
  page = await openBrowser({ width: 390, height: 844 });
  await page.goto(studioUrl);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(() => window.__GRAPHYSX__?.rules.get()?.laps === 10);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), authored);
  assert.equal(await readStoredScene(page, savedName), savedRaw);
  const anchored = await page.evaluate(() => {
    const api = window.__GRAPHYSX__, subjectId = api.rules.get().subjectId;
    const [ball] = api.query({ ids: [subjectId] });
    const [arrow] = api.query({ ids: [ball.steering.arrowId] });
    return { ball: ball.position, arrow: arrow.position };
  });
  assert.deepEqual(anchored.arrow, anchored.ball);
  assert.deepEqual(errors, []);
  await writeFile(path.join(output, "scene3d-race-options.json"), JSON.stringify({ passed: true, defaultRings: 2, allRings: true, laps: 10, limitSeconds: 300, studioReload: true }) + "\n");
  console.log("PASS Scene3D source default, all-ring finish, ten ordered laps, five-minute results and fresh replay, and exact cold Studio save");
} finally {
  await context?.close();
}
