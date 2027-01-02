import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import {
  canonicalScene,
  enterCompleteStudio,
  sceneDocument,
  waitForStoredScene,
} from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/fronde");
await mkdir(artifacts, { recursive: true });
const profile = await mkdtemp(path.join(tmpdir(), "gx-fronde-"));
const runs = [],
  errors = [],
  saves = [];
let browser, page;

async function open(mobile = false) {
  browser = await launchPersistentSmokeContext(profile, {
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: "reduce",
  });
  page = applySmokeTimeout(await browser.newPage());
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("requestfailed", (r) => {
    if (r.failure()?.errorText !== "net::ERR_ABORTED") errors.push(r.url() + " " + r.failure()?.errorText);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url() + " " + r.status());
  });
}
const shot = (name) => page.screenshot({ path: path.join(artifacts, "fronde-" + name + ".png") });
const read = () => page.evaluate(() => JSON.parse(window.render_game_to_text()).application);
const ready = async () => {
  await page.locator("[data-os-fire]").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
};
async function save(world) {
  const before = await sceneDocument(page);
  await page.click("[data-os-studio]");
  await enterCompleteStudio(page);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(before));
  const toolbar = page.locator(".gx-ed-toolbar");
  await toolbar.getByRole("button", { name: "+ Box", exact: true }).click();
  const edited = await sceneDocument(page);
  assert.equal(edited.entities.length, before.entities.length + 1);
  const title = "Fronde " + world;
  page.once("dialog", (d) => d.accept(title));
  await toolbar.getByRole("button", { name: "Save", exact: true }).click();
  const stored = JSON.parse(await waitForStoredScene(page, title));
  assert.deepEqual(canonicalScene(stored), canonicalScene(edited));
  const download = page.waitForEvent("download");
  await toolbar.getByRole("button", { name: "Export", exact: true }).click();
  const file = path.join(artifacts, "fronde-" + world + ".json");
  await (await download).saveAs(file);
  assert.deepEqual(canonicalScene(JSON.parse(await readFile(file, "utf8"))), canonicalScene(stored));
  await browser.close();
  await open();
  await page.goto(new URL("?host=editor&paused=1&localScene=" + encodeURIComponent(title), base).href);
  await page.waitForFunction(
    (name) => JSON.parse(window.render_game_to_text?.() || "{}").studio?.savedName === name,
    title,
  );

  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(stored));
  await page.click("[data-studio-action=test]");
  await ready();
  const personalBest = () => page.evaluate((id) => localStorage.getItem("graphysx.fronde.v1." + id), world);
  const beforeTest = await personalBest();
  assert.ok(Number(beforeTest) > 0);
  await setAim(world);
  await page.click("[data-os-fire]");
  await page.waitForFunction(() =>
    document.querySelector("[data-os-status]")?.textContent.includes("Mission réussie"),
  );
  const result = await checkWin(world);
  assert.doesNotMatch(await page.textContent("[data-os-record]"), /Record/);
  await shot(world + "-studio-win");
  await page.click("[data-os-reset]");
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(stored));
  assert.equal(await personalBest(), beforeTest);
  await page.click("[data-os-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(stored));
  saves.push({ title, entities: stored.entities.length, exported: true, cold: true, result });
  console.log("PASS Studio edit, export, restart and win", world);
}

const solutions = {
  moon: [-4, 65, 0],
  venus: [20, 65, 1],
  earth: [-10, 55, 1],
  mars: [18, 55, 2],
  trio: [10, 50, 2],
};
async function setAim(world) {
  const [angle, power] = solutions[world];
  await page.locator(".os-controls input").nth(0).fill(String(angle));
  await page.locator(".os-controls input").nth(1).fill(String(power));
}
async function checkWin(world) {
  const run = await page.evaluate(() => window.__GRAPHYSX__.rules.status());
  assert.equal(run.phase, "complete");
  assert.equal(run.checkpointIndex, solutions[world][2]);
  assert.ok(!run.desynced && run.elapsedSeconds > 0 && run.elapsedSeconds < 7);
  return run.elapsedSeconds;
}
const fire = () =>
  page.evaluate(() => {
    document.querySelector("[data-os-fire]").click();
    window.advanceTime(7200);
    return JSON.parse(window.render_game_to_text()).application;
  });

try {
  await open();
  await page.goto(new URL("?intro=0", base).href);
  await page.click(".gx-welcome .gx-go-games");
  await page.click('[data-collection="all"]');
  await page.click('[data-course-id="archive-fronde"]');
  await ready();
  await shot("menu");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowRight");
  assert.equal((await read()).angle, 1);
  assert.equal((await read()).power, 70);
  await page.keyboard.press("Space");
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).application.ticks > 2);
  await page.keyboard.press("Space");
  const frozen = await read();
  assert.equal(frozen.phase, "paused");
  await page.evaluate(() => window.advanceTime(1000));
  assert.deepEqual((await read()).position, frozen.position);
  await page.click("[data-os-fire]");
  assert.equal((await read()).phase, "flying");
  await page.keyboard.press("r");
  assert.ok((await read()).previous > 2);
  await page.click("[data-mission=earth]");
  assert.equal((await fire()).phase, "impact");
  await page.click("[data-mission=moon]");
  assert.equal((await fire()).phase, "miss");
  await page.click("[data-os-fire]");
  for (const world of Object.keys(solutions)) {
    assert.equal((await read()).route, world);
    await setAim(world);
    await shot(world + "-aim");
    const result = await fire();
    assert.equal(result.phase, "won", JSON.stringify(result));
    assert.equal(result.best, await checkWin(world));
    await shot(world + "-win");
    runs.push(result);
    console.log("PASS", world, result.best);
    await page.click("[data-os-fire]");
  }
  for (const world of Object.keys(solutions)) {
    await page.goto(new URL("?app=fronde&mission=" + world, base).href);
    await ready();
    await save(world);
  }
  for (const world of Object.keys(solutions).reverse()) {
    const previous = path.join(artifacts, "fronde-" + world + ".json");
    const chooser = page.waitForEvent("filechooser");
    const action = page.locator("[data-studio-action=import]");
    if (!(await action.isVisible())) await page.locator(".gx-studio-file summary").click();
    await action.click();
    await (await chooser).setFiles(previous);
    await page.waitForFunction((id) => window.__GRAPHYSX__.state().world.id === id, "voie-lactee-shot-" + world);
    assert.deepEqual(
      canonicalScene(await sceneDocument(page)),
      canonicalScene(JSON.parse(await readFile(previous, "utf8"))),
    );
  }
  await browser.close();
  await open(true);
  for (const [width, height, world] of [
    [390, 844, "moon"],
    [320, 700, "trio"],
    [844, 390, "mars"],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(new URL("?app=fronde&mission=" + world, base).href);
    await ready();
    assert.equal((await read()).best, runs.find((r) => r.route === world).best);
    await shot(world + "-touch");
    for (const q of ["[data-os-fire]", "[data-os-reset]", ".os-pin", "[data-os-studio]"]) {
      const box = await page.locator(q).first().boundingBox();
      assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, q);
    }
    await page.touchscreen.tap(width * 0.63, height * 0.48);
    assert.notEqual((await read()).angle, 0);
    await page.locator("[data-os-fire]").tap();
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    assert.equal((await read()).phase, "paused");
    await page.locator("[data-os-reset]").tap();
    assert.equal((await read()).phase, "aim");
  }
  assert.deepEqual(errors, []);
  await writeFile(
    path.join(artifacts, "fronde-result.json"),
    JSON.stringify({ base, runs, saves, reimport: true, touch: true, errors }, null, 2),
  );
  console.log("PASS collision, miss, pause, all imports, records and touch");
} catch (error) {
  console.error(errors.slice(0, 5));
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await browser?.close();
  await rm(profile, { recursive: true, force: true });
}
