import { routes, play } from "./impact-route-driver.mjs";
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
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/impact");
await mkdir(artifacts, { recursive: true });
const profile = await mkdtemp(path.join(tmpdir(), "gx-impact-"));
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
const shot = (name) => page.screenshot({ path: path.join(artifacts, "impact-" + name + ".png") });
const read = () => page.evaluate(() => JSON.parse(window.render_game_to_text()).application);
const ready = async () => {
  await page.locator("[data-ip-start]").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
};
async function save(world) {
  const before = await sceneDocument(page);
  await page.click("[data-ip-studio]");
  await enterCompleteStudio(page);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(before));
  const toolbar = page.locator(".gx-ed-toolbar");
  await toolbar.getByRole("button", { name: "+ Box", exact: true }).click();
  const edited = await sceneDocument(page);
  assert.equal(edited.entities.length, before.entities.length + 1);
  const title = "Impact " + world;
  page.once("dialog", (d) => d.accept(title));
  await toolbar.getByRole("button", { name: "Save", exact: true }).click();
  const stored = JSON.parse(await waitForStoredScene(page, title));
  assert.deepEqual(canonicalScene(stored), canonicalScene(edited));
  const download = page.waitForEvent("download");
  await toolbar.getByRole("button", { name: "Export", exact: true }).click();
  const file = path.join(artifacts, "impact-" + world + ".json");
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
  await page.locator("[data-ip-pause]").waitFor();
  const result = await play(page, world, false);
  await shot(world + "-studio-win");
  const reset = await page.evaluate(() => {
    document.querySelector("[data-ip-reset]").click();
    return window.__GRAPHYSX__.query({ tag: "impact-target" }).map((e) => e.rotationDegrees);
  });
  assert.equal(reset.length, 20);
  assert.ok(
    reset.every((r) => r.every((n) => Math.abs(n) < 0.001)),
    JSON.stringify(reset),
  );
  await page.click("[data-ip-studio]");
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
  await page.click('[data-course-id="archive-impact"]');
  await ready();
  await shot("menu");
  await page.click("[data-ip-start]");
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).application.player.position[2] < 13);
  await page.keyboard.up("ArrowUp");
  await page.keyboard.press("Space");
  assert.ok((await read()).kickReady > 0);
  await page.keyboard.press("p");
  assert.equal((await read()).paused, true);
  await page.click("[data-ip-pause]");
  await page.keyboard.press("r");
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "ArrowDown" }));
    window.advanceTime(2500);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "ArrowDown" }));
  });
  assert.equal((await read()).phase, "fell");
  await page.evaluate(() => {
    document.querySelector("[data-ip-reset]").click();
    for (let i = 0; i < 3; i++) window.advanceTime(30000);
  });
  assert.equal((await read()).phase, "timeout");
  assert.equal((await read()).best, null);
  await page.click("[data-ip-menu]");
  for (const table of Object.keys(routes)) {
    await page.click("[data-ip-map=" + table + "]");
    assert.equal((await read()).table, table);
    await page.evaluate(() => {
      document.querySelector("[data-ip-start]").click();
      for (let i = 0; i < 3; i++) window.advanceTime(30000);
    });
    const idle = await read();
    assert.equal(idle.phase, "timeout");
    assert.equal(idle.score.count, 0);
    assert.equal(idle.best, null);
    await page.click("[data-ip-menu]");
    const result = await play(page, table, true);
    const app = await read();
    assert.equal(app.phase, "won");
    assert.ok(app.paused && app.score.clean);
    assert.equal(app.best, app.score.elapsed);
    runs.push({ table, best: app.best, idle: idle.score, result });
    await shot(table + "-win");
    console.log("PASS", table, app.score);
    await page.click("[data-ip-again]");
    assert.equal((await read()).table, { towers: "banks", banks: "bridge", bridge: "bridge" }[table]);
    await page.click("[data-ip-menu]");
    await page.click("[data-ip-map=" + table + "]");
    await save(table);
    await page.goto(new URL("?app=impact", base).href);
    await ready();
  }
  await page.click("[data-ip-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  for (const world of ["bridge", "banks", "towers"]) {
    const previous = path.join(artifacts, "impact-" + world + ".json");
    const chooser = page.waitForEvent("filechooser");
    const action = page.locator("[data-studio-action=import]");
    if (!(await action.isVisible())) await page.locator(".gx-studio-file summary").click();
    await action.click();
    await (await chooser).setFiles(previous);
    await page.waitForFunction((id) => window.__GRAPHYSX__.state().world.id === id, "archive-impact-" + world);
    assert.deepEqual(
      canonicalScene(await sceneDocument(page)),
      canonicalScene(JSON.parse(await readFile(previous, "utf8"))),
    );
  }
  await browser.close();
  await open(true);
  const touch = await page.context().newCDPSession(page);
  for (const [width, height, table] of [
    [390, 844, "towers"],
    [320, 700, "bridge"],
    [844, 390, "banks"],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(new URL("?app=impact&table=" + table, base).href);
    await ready();
    assert.equal((await read()).best, runs.find((r) => r.table === table).best);
    await shot(table + "-narrow-menu");
    assert.ok(
      await page
        .locator("[data-ip-start]")
        .evaluate((b) => b.getBoundingClientRect().bottom <= b.closest(".ip-menu").getBoundingClientRect().bottom),
    );
    await page.locator("[data-ip-start]").tap();
    await shot(table + "-narrow");
    const points = [];
    for (const dir of ["up", "left"]) {
      const box = await page.locator("[data-dir=" + dir + "]").boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height);
      points.push({ x: box.x + box.width / 2, y: box.y + box.height / 2, id: points.length });
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points });
    }
    assert.deepEqual((await read()).held.sort(), ["left", "up"]);
    await page.evaluate(() => window.advanceTime(180));
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    assert.deepEqual((await read()).held, []);
    assert.ok((await read()).player.position[2] < 13.5);
    await page.locator("[data-ip-kick]").tap();
    assert.ok((await read()).kickReady > 0);
    await page.locator("[data-ip-reset]").tap();
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    assert.equal((await read()).paused, true);
  }
  assert.deepEqual(errors, []);
  await writeFile(
    path.join(artifacts, "impact-result.json"),
    JSON.stringify({ base, runs, saves, reimport: true, touch: true, errors }, null, 2),
  );
  console.log("PASS failure, timeout, all imports, records and simultaneous touch");
} catch (error) {
  console.error(errors.slice(0, 5));
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await browser?.close();
  await rm(profile, { recursive: true, force: true });
}
