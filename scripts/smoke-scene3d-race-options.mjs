import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, namedSave, sceneDocument } from "./studio-smoke-helpers.mjs";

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
  await page.waitForFunction(() => !document.querySelector("[data-ng-race-option]").disabled);
  const rules = () => page.evaluate(() => window.__GRAPHYSX__.rules.get());
  const run = () => page.evaluate(() => window.__GRAPHYSX__.rules.status());
  assert.equal((await rules()).collectibles.targetCount, 2);
  await picker.selectOption("rings");
  assert.equal((await rules()).completion, "collectibles");
  assert.equal((await rules()).collectibles.targetCount, undefined);
  assert.ok((await run()).collectibleTarget > 2);
  assert.equal((await run()).collectibleTarget, (await run()).collectibleCount);
  await picker.selectOption("laps");
  assert.equal((await rules()).completion, "goals");
  assert.equal((await run()).laps, 10);
  assert.equal((await rules()).collectibles.requiredToFinish, false);
  await picker.selectOption("timed");
  assert.equal((await rules()).completion, "manual");
  assert.equal((await rules()).timer.limitSeconds, 300);
  await page.click("[data-ng-play]");
  await page.evaluate(() => {
    const { api } = window.__GRAPHYSX_HOST__;
    api.pause(true);
    for (let interval = 0; interval < 10; interval++) api.step(30);
    if (api.rules.status().phase === "running") api.step(1 / 60);
  });
  await page.locator("[data-ng-notice]").filter({ hasText: "Temps écoulé" }).waitFor();
  assert.equal((await run()).phase, "expired");
  assert.ok((await run()).elapsedSeconds >= 300);
  await page.click("[data-ng-play]");
  assert.equal((await run()).phase, "running");
  await page.click("[data-ng-menu]");
  await picker.selectOption("laps");
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, "scene3d-select-race.png") });
  await page.click("[data-ng-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const authored = canonicalScene(await sceneDocument(page));
  assert.equal(authored.rules.laps, 10);
  await namedSave(page, "Suzanne · dix tours QA");
  const studioUrl = page.url();
  await context.close();
  context = undefined;
  page = await openBrowser({ width: 390, height: 844 });
  await page.goto(studioUrl);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(() => window.__GRAPHYSX__?.rules.get()?.laps === 10);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), authored);
  assert.deepEqual(errors, []);
  await writeFile(path.join(output, "scene3d-race-options.json"), JSON.stringify({ passed: true, defaultRings: 2, allRings: true, laps: 10, limitSeconds: 300, studioReload: true }) + "\n");
  console.log("PASS Scene3D source default, all-ring inventory, ten laps, five-minute expiration and cold Studio save");
} finally {
  await context?.close();
}
