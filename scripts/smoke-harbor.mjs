import { routes, play } from "./harbor-route-driver.mjs";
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
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/harbor");
await mkdir(artifacts, { recursive: true });
const profile = await mkdtemp(path.join(tmpdir(), "gx-harbor-"));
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
const shot = (name) => page.screenshot({ path: path.join(artifacts, "harbor-" + name + ".png") });
const read = () => page.evaluate(() => JSON.parse(window.render_game_to_text()).application);
const ready = async () => {
  await page.locator("[data-sea-start]").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
};
async function save(world) {
  const before = await sceneDocument(page);
  await page.click("[data-sea-studio]");
  await enterCompleteStudio(page);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(before));
  const toolbar = page.locator(".gx-ed-toolbar");
  await toolbar.getByRole("button", { name: "+ Box", exact: true }).click();
  const edited = await sceneDocument(page);
  assert.equal(edited.entities.length, before.entities.length + 1);
  const title = "Harbor " + world;
  page.once("dialog", (d) => d.accept(title));
  await toolbar.getByRole("button", { name: "Save", exact: true }).click();
  const stored = JSON.parse(await waitForStoredScene(page, title));
  assert.deepEqual(canonicalScene(stored), canonicalScene(edited));
  const download = page.waitForEvent("download");
  await toolbar.getByRole("button", { name: "Export", exact: true }).click();
  const file = path.join(artifacts, "harbor-" + world + ".json");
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
  await page.locator("[data-sea-pause]").waitFor();
  const personalBest = () => page.evaluate((id) => localStorage.getItem("graphysx.harbor.v1." + id), world);
  const beforeTest = await personalBest();
  assert.ok(Number(beforeTest) > 0);
  const result = await play(page, world, false);
  assert.doesNotMatch(await page.textContent(".sea-end p"), /Record/);
  await shot(world + "-studio-win");
  const reset = await page.evaluate(() => {
    document.querySelector("[data-sea-retry]").click();
    return window.__GRAPHYSX__.query({ ids: ["harbor-tug", "harbor-tug-hull"] }).map((e) => e.position);
  });
  assert.deepEqual(reset, [
    [0, 0, 9.7],
    [0, 0, 9.7],
  ]);
  assert.equal(await personalBest(), beforeTest);
  await page.click("[data-sea-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.equal((await sceneDocument(page)).entities.length, edited.entities.length);
  saves.push({ title, entities: stored.entities.length, exported: true, cold: true, result });
  console.log("PASS Studio edit, export, restart and win", world);
}

// Aim with directional keys only. No pose, impulse or event writes.

try {
  await open();
  await page.goto(new URL("?intro=0", base).href);
  await page.click(".gx-welcome .gx-go-games");
  await page.click('[data-collection="all"]');
  await page.click('[data-course-id="archive-harbor"]');
  await ready();
  await shot("menu");
  await page.click("[data-sea-start]");
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).application.player.position[2] < 9.3);
  await page.keyboard.up("ArrowUp");
  await page.keyboard.down("Space");
  assert.ok((await read()).held.includes("boost"));
  await page.keyboard.up("Space");
  await page.keyboard.press("p");
  assert.equal((await read()).paused, true);
  await page.click("[data-sea-pause]");
  await page.keyboard.press("r");
  const wrong = await page.evaluate(() => {
    const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
    key("keydown", "ArrowUp");
    window.advanceTime(220);
    key("keyup", "ArrowUp");
    key("keydown", "ArrowRight");
    window.advanceTime(2370);
    key("keyup", "ArrowRight");
    return JSON.parse(window.render_game_to_text()).application;
  });
  assert.ok(wrong.player.position[0] > 10 && wrong.player.position[0] < 13, JSON.stringify(wrong.player.position));
  assert.ok(Math.hypot(wrong.player.position[0] - 11, wrong.player.position[2] - 8) < 1.68);
  const shore = await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowRight" }));
    window.advanceTime(380);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "ArrowRight" }));
    return JSON.parse(window.render_game_to_text()).application.player.position;
  });
  assert.ok(shore[0] < 13.1 && Math.hypot(shore[0] - 17.4, shore[2] - 8) > 4.48, JSON.stringify(shore));
  assert.equal(wrong.run.checkpointIndex, 0);
  assert.equal(wrong.run.nextCheckpointId, "dock-market");
  await page.click("[data-sea-menu]");
  for (const voyage of Object.keys(routes)) {
    await page.click("[data-voyage=" + voyage + "]");
    assert.equal((await read()).voyage, voyage);
    await page.evaluate(() => {
      document.querySelector("[data-sea-start]").click();
      for (let i = 0; i < 3; i++) window.advanceTime(30000);
    });
    const idle = await read();
    assert.equal(idle.phase, "expired");
    assert.equal(idle.run.checkpointIndex, 0);
    assert.equal(idle.best, null);
    await page.click("[data-sea-menu]");
    const result = await play(page, voyage, true);
    const app = await read();
    assert.equal(app.phase, "complete");
    assert.ok(app.paused && !app.run.desynced);
    assert.equal(app.best, app.run.elapsedSeconds);
    runs.push({ voyage, best: app.best, idle: idle.run.phase, result });
    await shot(voyage + "-win");
    console.log("PASS", voyage, app.run.elapsedSeconds);
    await page.click("[data-sea-next]");
    assert.equal((await read()).voyage, { bay: "wreck", wreck: "convoy", convoy: "convoy" }[voyage]);
    await page.click("[data-sea-menu]");
    await page.click("[data-voyage=" + voyage + "]");
    await save(voyage);
    await page.goto(new URL("?app=harbor", base).href);
    await ready();
  }
  await page.click("[data-sea-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  for (const world of ["convoy", "wreck", "bay"]) {
    const previous = path.join(artifacts, "harbor-" + world + ".json");
    const chooser = page.waitForEvent("filechooser");
    const action = page.locator("[data-studio-action=import]");
    if (!(await action.isVisible())) await page.locator(".gx-studio-file summary").click();
    await action.click();
    await (await chooser).setFiles(previous);
    await page.waitForFunction((id) => window.__GRAPHYSX__.state().world.id === id, "dominus-harbor-" + world);
    assert.deepEqual(
      canonicalScene(await sceneDocument(page)),
      canonicalScene(JSON.parse(await readFile(previous, "utf8"))),
    );
  }
  await browser.close();
  await open(true);
  const touch = await page.context().newCDPSession(page);
  for (const [width, height, voyage] of [
    [390, 844, "bay"],
    [320, 700, "convoy"],
    [844, 390, "wreck"],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(new URL("?app=harbor&voyage=" + voyage, base).href);
    await ready();
    assert.equal((await read()).best, runs.find((r) => r.voyage === voyage).best);
    await shot(voyage + "-narrow-menu");
    assert.ok(
      await page
        .locator("[data-sea-start]")
        .evaluate((b) => b.getBoundingClientRect().bottom <= b.closest(".ip-menu").getBoundingClientRect().bottom),
    );
    await page.locator("[data-sea-start]").tap();
    await shot(voyage + "-narrow");
    const points = [];
    for (const dir of ["up", "left", "boost"]) {
      const box = await page.locator("[data-sail=" + dir + "]").boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height);
      points.push({ x: box.x + box.width / 2, y: box.y + box.height / 2, id: points.length });
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points });
    }
    assert.deepEqual((await read()).held.sort(), ["boost", "left", "up"]);
    await page.evaluate(() => window.advanceTime(180));
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    assert.deepEqual((await read()).held, []);
    assert.ok((await read()).player.position[2] < 9.65);
    await page.locator("[data-sea-retry]").tap();
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    assert.equal((await read()).paused, true);
  }
  assert.deepEqual(errors, []);
  await writeFile(
    path.join(artifacts, "harbor-result.json"),
    JSON.stringify({ base, runs, saves, reimport: true, touch: true, errors }, null, 2),
  );
  console.log("PASS wrong dock and physical shore contact, timeout, all imports, records and simultaneous touch");
} catch (error) {
  console.error(errors.slice(0, 5));
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await browser?.close();
  await rm(profile, { recursive: true, force: true });
}
