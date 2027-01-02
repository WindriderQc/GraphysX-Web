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
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/sillage");
await mkdir(artifacts, { recursive: true });
const profile = await mkdtemp(path.join(tmpdir(), "gx-sillage-"));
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
const shot = (name) => page.screenshot({ path: path.join(artifacts, "sillage-" + name + ".png") });
const read = () => page.evaluate(() => JSON.parse(window.render_game_to_text()).application);
const ready = async () => {
  await page.locator(".gx-sillage[data-phase=ready]").waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
};
const record = (i) => page.evaluate((level) => localStorage.getItem("graphysx.sillage.v1." + level), i);
const advance = (ms) => page.evaluate((ms) => window.advanceTime(ms), ms);
async function save() {
  const before = await sceneDocument(page);
  await page.click("[data-sl-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(before));
  await selectStudioObject(page, "sl-gate-0");
  const x = page.getByLabel("Position X", { exact: true });
  await x.fill("-8");
  await x.press("Tab");
  await page.waitForFunction(() => window.__GRAPHYSX__.query({ ids: ["sl-gate-0"] })[0].position[0] === -8);
  await enterCompleteStudio(page);
  const toolbar = page.locator(".gx-ed-toolbar");
  const edited = await sceneDocument(page);
  assert.notDeepEqual(canonicalScene(edited), canonicalScene(before));
  const title = "Sillage edit";
  page.once("dialog", (d) => d.accept(title));
  await toolbar.getByRole("button", { name: "Save", exact: true }).click();
  const stored = JSON.parse(await waitForStoredScene(page, title));
  assert.deepEqual(canonicalScene(stored), canonicalScene(edited));
  const download = page.waitForEvent("download");
  await toolbar.getByRole("button", { name: "Export", exact: true }).click();
  const file = path.join(artifacts, "sillage-local.json");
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
  assert.match(await page.textContent(".gx-sillage [role=status]"), /Essai Studio/);
  await page.click("[data-sl-start]");
  await page.waitForFunction(() => window.__GRAPHYSX__.query({ ids: ["sl-plane"] })[0].position[2] < -24);
  assert.equal(await page.locator(".sl-stats em").getAttribute("aria-label"), "2 vies");
  await shot("cold");

  await page.click("[data-sl-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(stored));
  await page.goto(new URL("?app=sillage", base).href);
  await ready();
  await page.click("[data-sl-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const chooser = page.waitForEvent("filechooser");
  const action = page.locator("[data-studio-action=import]");
  if (!(await action.isVisible())) await page.locator(".gx-studio-file summary").click();
  await action.click();
  await (await chooser).setFiles(file);
  await page.waitForFunction(() => window.__GRAPHYSX__.query({ ids: ["sl-gate-0"] })[0]?.position[0] === -8);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(stored));
  saves.push({ edit: "Gate 1 X -8", cold: true, local: true, exported: true, reimported: true });
  console.log("PASS Studio edit, export, cold play and import");
}
try {
  await open();
  await page.goto(new URL("?intro=0", base).href);
  await page.click(".gx-welcome .gx-go-games");
  await page.click('[data-collection="all"]');
  await page.click('[data-course-id="archive-sillage"]');
  await ready();
  await shot("menu");
  await page.click("[data-sl-help]");
  await page.click("[data-sl-close]");
  await page.click("[data-sl-start]");
  await page.keyboard.down("ArrowLeft");
  await advance(240);
  await page.keyboard.up("ArrowLeft");
  assert.ok((await read()).position[0] < -1);
  await page.keyboard.press("Space");
  const paused = await read();
  assert.equal(paused.phase, "pause");
  await advance(800);
  assert.deepEqual(await read(), paused);
  await page.click("[data-sl-start]");
  await page.keyboard.down("ArrowLeft");
  await advance(30000);
  await page.keyboard.up("ArrowLeft");
  const loss = await read();
  assert.equal(loss.misses, 3);
  assert.equal(loss.phase, "end");
  assert.equal(loss.best, 0);
  runs.push(loss);
  await shot("loss");
  await page.keyboard.press("r");
  await ready();
  for (const [index, count] of [8, 12, 16].entries()) {
    assert.equal((await read()).level, index + 1);
    await page.click("[data-sl-start]");
    await page.keyboard.down("Shift");
    assert.ok((await read()).boost);
    await advance(340);
    await page.keyboard.up("Shift");
    await shot("flight-" + (index + 1));
    // Follow the next ring using keyboard inputs on the ordinary app clock.
    const result = await page.evaluate(() => {
      let s = window.advanceTime(0);
      for (let i = 0; i < 900 && !s.done; i++) {
        const { x, y } = s.next;
        const dx = x - s.position[0] - s.vx * 0.075,
          dy = y - s.position[1] - s.vy * 0.075;
        const keys = [];
        if (Math.abs(dx) > 0.26) keys.push(dx > 0 ? "ArrowRight" : "ArrowLeft");
        if (Math.abs(dy) > 0.26) keys.push(dy > 0 ? "ArrowUp" : "ArrowDown");
        const send = (type) => keys.forEach((code) => window.dispatchEvent(new KeyboardEvent(type, { code })));
        send("keydown");
        s = window.advanceTime(50);
        send("keyup");
      }
      return s;
    });
    assert.ok(result.won && result.perfect >= count - 2 && result.passed === count, JSON.stringify(result));
    assert.equal(result.best, result.score);
    assert.equal(result.best, Number(await record(index)));
    runs.push(result);
    await shot("win-" + (index + 1));
    console.log("PASS flight", index + 1, result.score, result.perfect);
    if (index < 2) {
      await page.click("[data-sl-next]");
      await ready();
    }
  }
  await page.selectOption("[data-sl-route]", "0");
  await ready();
  const best = await record(0);
  await save();
  assert.equal(await record(0), best);
  await browser.close();
  await open(true);
  for (const [width, height] of [
    [390, 844],
    [320, 640],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(new URL("?app=sillage&flight=3", base).href);
    await ready();
    assert.equal((await read()).level, 3);
    assert.equal((await read()).best, runs[3].score);
    for (const b of await page.locator(".gx-sillage button:visible,.gx-sillage select:visible").all()) {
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
    await shot("menu-" + width);
    await page.tap("[data-sl-start]");
    const cdp = await browser.newCDPSession(page);
    const send = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    const p = { id: 1, x: width / 2, y: height / 2 };
    await send("touchStart", [p]);
    const box = await page.locator("[data-sl-boost]").boundingBox();
    const on = { id: 2, x: box.x + 10, y: box.y + 10 };
    await send("touchStart", [p, on]);
    await send("touchMove", [{ ...p, x: p.x + 48, y: p.y - 48 }, on]);
    await advance(300);
    const moved = await read();
    assert.ok(moved.boost && moved.position[0] > 1 && moved.position[1] > 11, JSON.stringify(moved));
    await shot("touch-" + width);
    await send("touchEnd", []);
    await page.waitForFunction(() => !JSON.parse(window.render_game_to_text()).application.boost);
    await cdp.detach();
  }
  assert.deepEqual(errors, []);
  await writeFile(
    path.join(artifacts, "sillage-result.json"),
    JSON.stringify({ base, runs, saves, touch: true, errors }, null, 2),
  );
  console.log("PASS flight, boost, records, keyboard and multi-touch");
} catch (error) {
  console.error(errors.slice(0, 5));
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await browser?.close();
  await rm(profile, { recursive: true, force: true });
}
