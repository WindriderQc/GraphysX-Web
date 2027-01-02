import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import {
  canonicalScene,
  enterCompleteStudio,
  selectStudioObject,
  sceneDocument,
  waitForStoredScene,
} from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/rebond");
await mkdir(artifacts, { recursive: true });
const profile = await mkdtemp(path.join(tmpdir(), "gx-rebond-"));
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
const shot = (name) => page.screenshot({ path: path.join(artifacts, "rebond-" + name + ".png") });
const read = () => page.evaluate(() => JSON.parse(window.render_game_to_text()).application);
const ready = async () => {
  await page.locator(".gx-rebond[data-phase=ready]").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
};
const record = () => page.evaluate(() => localStorage.getItem("graphysx.rebond.v1"));
const advance = (ms) => page.evaluate((ms) => window.advanceTime(ms), ms);
async function save() {
  const before = await sceneDocument(page);
  await page.click("[data-rb-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(before));
  await selectStudioObject(page, "rb-pad-0");
  const x = page.getByLabel("Position X", { exact: true });
  await x.fill("-4");
  await x.press("Tab");
  await page.waitForFunction(() => window.__GRAPHYSX__.query({ ids: ["rb-pad-0"] })[0].position[0] === -4);
  await enterCompleteStudio(page);
  const toolbar = page.locator(".gx-ed-toolbar");
  const edited = await sceneDocument(page);
  assert.notDeepEqual(canonicalScene(edited), canonicalScene(before));
  const title = "Rebond local";
  page.once("dialog", (d) => d.accept(title));
  await toolbar.getByRole("button", { name: "Save", exact: true }).click();
  const stored = JSON.parse(await waitForStoredScene(page, title));
  assert.deepEqual(canonicalScene(stored), canonicalScene(edited));
  const download = page.waitForEvent("download");
  await toolbar.getByRole("button", { name: "Export", exact: true }).click();
  const file = path.join(artifacts, "rebond-local.json");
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
  assert.match(await page.textContent(".gx-rebond [role=status]"), /J2/);
  await page.click("[data-rb-start]");
  await page.keyboard.down("d");
  await page.waitForFunction(() => {
    const api = window.__GRAPHYSX__,
      x = (id) => api.query({ ids: [id] })[0].position[0];
    return x("rb-pad-0") === -4 && x("rb-pad-1") > 1 && Math.abs(x("rb-puck")) > 0.2;
  });
  await page.keyboard.up("d");
  await shot("cold");
  await page.click("[data-rb-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(stored));
  await page.goto(new URL("?app=rebond", base).href);
  await ready();
  await page.click("[data-rb-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const chooser = page.waitForEvent("filechooser");
  const action = page.locator("[data-studio-action=import]");
  if (!(await action.isVisible())) await page.locator(".gx-studio-file summary").click();
  await action.click();
  await (await chooser).setFiles(file);
  await page.waitForFunction(() => window.__GRAPHYSX__.query({ ids: ["rb-pad-0"] })[0]?.position[0] === -4);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(stored));
  saves.push({ edit: "J1 X -4", cold: true, local: true, exported: true, reimported: true });
  console.log("PASS Studio edit, export, cold play and import");
}
try {
  await open();
  await page.goto(new URL("?intro=0", base).href);
  await page.click(".gx-welcome .gx-go-games");
  await page.click('[data-collection="all"]');
  await page.click('[data-course-id="archive-rebond"]');
  await ready();
  await shot("menu");
  await page.click("[data-rb-help]");
  await page.click("[data-rb-close]");
  await page.click("[data-rb-start]");
  await page.keyboard.down("ArrowLeft");
  await advance(240);
  await page.keyboard.up("ArrowLeft");
  assert.ok((await read()).pads[0] < -4);
  await page.keyboard.press("Space");
  const paused = await read();
  assert.equal(paused.phase, "pause");
  await advance(1000);
  assert.deepEqual(await read(), paused);
  await page.click("[data-rb-start]");
  await advance(180000);
  const loss = await read();
  assert.equal(loss.score[1], 5);
  runs.push(loss);
  await page.click("[data-rb-start]");
  assert.deepEqual((await read()).score, [0, 0]);
  // Track the puck with the keyboard on the fixed clock, without changing the simulation.
  await page.evaluate(() => {
    const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
    for (let i = 0; i < 8000; i++) {
      const s = window.advanceTime(0);
      if (s.done) break;
      const dx = s.puck.x - s.pads[0],
        code = dx > 0 ? "ArrowRight" : "ArrowLeft";
      if (Math.abs(dx) > 0.4) key("keydown", code);
      window.advanceTime(25);
      key("keyup", code);
    }
  });
  const win = await read();
  assert.equal(win.score[0], 5, JSON.stringify(win));
  assert.equal(win.phase, "end");
  await shot("win");
  runs.push(win);
  const best = await record();
  assert.ok(Number(best) >= win.longest && win.longest > 0);
  await page.click("[data-rb-mode]");
  await ready();
  assert.ok((await read()).duel);
  await page.click("[data-rb-start]");
  await page.keyboard.down("d");
  await page.keyboard.down("ArrowLeft");
  await advance(350);
  await page.keyboard.up("ArrowLeft");
  await page.keyboard.up("d");
  const { pads } = await read();
  assert.ok(pads[0] < -5 && pads[1] > 5);
  await advance(300000);
  assert.ok((await read()).done);
  runs.push(await read());
  await page.keyboard.press("r");
  await ready();
  assert.equal(await record(), best);
  await save();
  assert.equal(await record(), best);
  await browser.close();
  await open(true);
  for (const [width, height] of [
    [390, 844],
    [320, 640],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(new URL("?app=rebond", base).href);
    await ready();
    assert.equal((await read()).best, Number(best));
    for (const b of await page.locator(".gx-rebond button:visible").all()) {
      const box = await b.boundingBox();
      assert.ok(
        box &&
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= width &&
          box.y + box.height <= height &&
          box.height >= 44,
        JSON.stringify(box),
      );
    }
    await page.tap("[data-rb-mode]");
    await ready();
    await page.tap("[data-rb-start]");
    await page.touchscreen.tap(width / 2 + 55, height * 0.35);
    await page.touchscreen.tap(width / 2 - 55, height * 0.65);
    await advance(400);
    const { pads } = await read();
    assert.ok(pads[0] < -2 && pads[1] > 2, JSON.stringify(pads));
    await shot("touch-" + width);
  }
  assert.deepEqual(errors, []);
  await writeFile(
    path.join(artifacts, "rebond-result.json"),
    JSON.stringify({ base, runs, saves, touch: true, errors }, null, 2),
  );
  console.log("PASS solo, local duel, records, keyboard and touch");
} catch (error) {
  console.error(errors.slice(0, 5));
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await browser?.close();
  await rm(profile, { recursive: true, force: true });
}
