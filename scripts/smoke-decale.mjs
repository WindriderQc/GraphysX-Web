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
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/decale");
await mkdir(artifacts, { recursive: true });
const profile = await mkdtemp(path.join(tmpdir(), "gx-decale-"));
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
const shot = (name) => page.screenshot({ path: path.join(artifacts, "decale-" + name + ".png") });
const read = () => page.evaluate(() => JSON.parse(window.render_game_to_text()).application);
const ready = async () => {
  await page.locator("[data-dc-hint]").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
};
async function save(world) {
  const before = await sceneDocument(page);
  await page.click("[data-dc-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(before));
  // Move a real target one row closer. The edited puzzle must win in one push.
  if (world === 1) {
    await selectStudioObject(page, "dock-0");
    const z = page.getByLabel("Position Z", { exact: true });
    await z.fill("-5");
    await z.press("Tab");
    await page.waitForFunction(() => window.__GRAPHYSX__.query({ ids: ["dock-0"] })[0].position[2] === -5);
  }
  await enterCompleteStudio(page);
  const toolbar = page.locator(".gx-ed-toolbar");
  if (world !== 1) await toolbar.getByRole("button", { name: "+ Box", exact: true }).click();
  const edited = await sceneDocument(page);
  assert.notDeepEqual(canonicalScene(edited), canonicalScene(before));
  const title = "Decale " + world;
  page.once("dialog", (d) => d.accept(title));
  await toolbar.getByRole("button", { name: "Save", exact: true }).click();
  const stored = JSON.parse(await waitForStoredScene(page, title));
  assert.deepEqual(canonicalScene(stored), canonicalScene(edited));
  const download = page.waitForEvent("download");
  await toolbar.getByRole("button", { name: "Export", exact: true }).click();
  const file = path.join(artifacts, "decale-" + world + ".json");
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
  const record = () => page.evaluate((i) => localStorage.getItem("graphysx.decale.v1." + i), world - 1);
  assert.equal(await record(), String(solutions[world - 1].length));
  const route = world === 1 ? "U" : solutions[world - 1];
  await play(route);
  await checkWin(route.length);
  await shot(world + "-studio-win");
  assert.equal(await record(), String(solutions[world - 1].length));
  await page.click("[data-dc-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(stored));
  saves.push({ world, edit: world === 1 ? "target" : "box", exported: true, cold: true, steps: route.length });
  console.log("PASS Studio edit, export, browser restart and win", world);
}
const solutions = [
  "UU",
  "RRRUULD",
  "RRURULULD",
  "RDLDLLUULUR",
  "LLDDRUURRDLULDD",
  "LDDLDRRRUUDDDRUUU",
  "RRUUDDDRRUULDLLUUURDD",
  "LLDLDDRUDDRUURRDLLDLULURRR",
  "LLDLULUURDRRLLDUUURRDDURDDLULD",
  "DDRRUULRUULDRDDDLLLUUURRLDDRURDUUDLLURURD",
];
async function play(path) {
  const names = { L: "ArrowLeft", R: "ArrowRight", U: "ArrowUp", D: "ArrowDown" };
  for (const step of path) await page.keyboard.press(names[step]);
}
async function checkWin(steps) {
  assert.equal(await page.textContent("[data-dc-count]"), steps + " pas");
  assert.ok(await page.locator("[data-dc-next]").isVisible());
  const placed = await page.evaluate(() => {
    const api = window.__GRAPHYSX__;
    const crates = api.query({ tag: "decale-crate" });
    const targets = api.query({ tag: "decale-dock" });
    return (
      crates.length === targets.length &&
      crates.every(
        (c) =>
          targets.some((t) => c.position[0] === t.position[0] && c.position[2] === t.position[2]) &&
          api.query({ ids: [c.id + "-lit"] })[0].visible,
      )
    );
  });
  assert.equal(placed, true);
}
try {
  await open();
  await page.goto(new URL("?intro=0", base).href);
  await page.click(".gx-welcome .gx-go-games");
  await page.click('[data-collection="all"]');
  await page.click('[data-course-id="archive-decale"]');
  await ready();
  await shot("menu");
  await page.click("[data-dc-help]");
  await page.keyboard.press("ArrowUp");
  await page.click("[data-dc-close]");
  await page.click("[data-dc-hint]");
  assert.match((await read()).guide, /↑/);
  await play("DLD");
  assert.equal((await read()).moves, 2);
  await page.keyboard.press("z");
  assert.equal((await read()).moves, 1);
  await page.click("[data-dc-reset]");
  await play("LURR");
  await page.keyboard.press("i");
  assert.match((await read()).guide, /Impasse/);
  await page.click("[data-dc-undo]");
  assert.deepEqual((await read()).crates, [13]);
  await page.keyboard.press("r");
  for (const [i, path] of solutions.entries()) {
    assert.equal((await read()).board, i + 1);
    assert.equal((await read()).moves, 0);
    if (i === 9) await shot("last");
    await play(path);
    await checkWin(path.length);
    const result = await read();
    assert.equal(result.phase, "won");
    assert.equal(result.best, path.length);
    runs.push(result);
    await shot("win-" + (i + 1));
    await page.click("[data-dc-next]");
    console.log("PASS board", i + 1, path.length);
  }
  for (const world of [1, 10]) {
    await page.goto(new URL("?app=decale&board=" + world, base).href);
    await ready();
    await save(world);
  }
  for (const world of [1, 10]) {
    const previous = path.join(artifacts, "decale-" + world + ".json");
    const chooser = page.waitForEvent("filechooser");
    const action = page.locator("[data-studio-action=import]");
    if (!(await action.isVisible())) await page.locator(".gx-studio-file summary").click();
    await action.click();
    await (await chooser).setFiles(previous);
    await page.waitForFunction((id) => window.__GRAPHYSX__.state().world.id === id, "common-decale-" + world);
    assert.deepEqual(
      canonicalScene(await sceneDocument(page)),
      canonicalScene(JSON.parse(await readFile(previous, "utf8"))),
    );
  }
  await browser.close();
  await open(true);
  const touch = await page.context().newCDPSession(page);
  for (const [width, height] of [
    [390, 844],
    [320, 640],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(new URL("?app=decale&board=10", base).href);
    await ready();
    assert.equal((await read()).best, 41);
    await shot("touch-" + width);
    await page.selectOption("[data-dc-board]", "0");
    for (const button of await page.locator(".gx-decale button:visible").all()) {
      const box = await button.boundingBox();
      assert.ok(
        box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height,
        await button.innerText(),
      );
    }
    await page.locator("[data-dc-key=U]").tap();
    assert.equal((await read()).moves, 1);
    await page.locator("[data-dc-undo]").tap();
    assert.equal((await read()).moves, 0);
    const x = width / 2,
      y = height / 2;
    for (const [type, touchPoints] of [
      ["touchStart", [{ x, y }]],
      ["touchMove", [{ x, y: y - 48 }]],
      ["touchEnd", []],
    ])
      await touch.send("Input.dispatchTouchEvent", { type, touchPoints });
    assert.equal((await read()).moves, 1);
    await page.locator("[data-dc-key=U]").tap();
    await checkWin(2);
    await shot("touch-win-" + width);
  }
  assert.deepEqual(errors, []);
  await writeFile(
    path.join(artifacts, "decale-result.json"),
    JSON.stringify({ base, runs, saves, reimport: true, touch: true, errors }, null, 2),
  );
  console.log("PASS hints, undo, imports, records, swipe and tap");
} catch (error) {
  console.error(errors.slice(0, 5));
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await browser?.close();
  await rm(profile, { recursive: true, force: true });
}
