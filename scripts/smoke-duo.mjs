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
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/duo");
await mkdir(artifacts, { recursive: true });
const profile = await mkdtemp(path.join(tmpdir(), "gx-duo-"));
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
const shot = (name) => page.screenshot({ path: path.join(artifacts, "duo-" + name + ".png") });
const read = () => page.evaluate(() => JSON.parse(window.render_game_to_text()).application);
const ready = async () => {
  await page.locator("[data-du-card]").first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
};
async function save(world) {
  const before = await sceneDocument(page);
  await page.click("[data-du-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(before));
  await selectStudioObject(page, "duo-01");
  const label = page.getByLabel("Nom de l’objet", { exact: true });
  await label.fill("Mon trésor");
  await label.press("Tab");
  await page.waitForFunction(() => window.__GRAPHYSX__.query({ ids: ["duo-01"] })[0].label === "Mon trésor");
  await enterCompleteStudio(page);
  const toolbar = page.locator(".gx-ed-toolbar");
  const edited = await sceneDocument(page);
  assert.notDeepEqual(canonicalScene(edited), canonicalScene(before));
  const title = "Duo " + world;
  page.once("dialog", (d) => d.accept(title));
  await toolbar.getByRole("button", { name: "Save", exact: true }).click();
  const stored = JSON.parse(await waitForStoredScene(page, title));
  assert.deepEqual(canonicalScene(stored), canonicalScene(edited));
  const download = page.waitForEvent("download");
  await toolbar.getByRole("button", { name: "Export", exact: true }).click();
  const file = path.join(artifacts, "duo-" + world + ".json");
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
  const record = () => page.evaluate((id) => localStorage.getItem("graphysx.duo.v1." + id), world);
  const beforeGame = await record();
  assert.equal(Number(beforeGame), sizes[world] + 1);
  const pairs = await positions();
  await solve(pairs);
  assert.equal(await card(0).locator("span").innerText(), "Mon trésor");
  assert.equal(await record(), beforeGame);
  await shot(world + "-studio-win");
  await page.click("[data-du-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(stored));
  saves.push({ world, cold: true, exported: true, pairs: pairs.length });
  console.log("PASS edited Studio, export, browser restart, win and restore", world);
}

const sizes = { port: 4, camp: 6, village: 8 };
const card = (i) => page.locator('[data-du-card="' + i + '"]');
async function positions() {
  const groups = await page.evaluate(() => {
    const cards = window.__GRAPHYSX__.query({ tag: "duo-card" }).sort((a, b) => a.id.localeCompare(b.id));
    const map = {};
    cards.forEach((e, i) => {
      if (e.asset.status !== "ready") throw Error(e.id);
      (map[e.asset.id] ??= []).push(i);
    });
    return Object.values(map);
  });
  assert.ok(groups.length >= 4 && groups.every((g) => g.length === 2));
  return groups;
}
async function solve(pairs, touch = false) {
  for (const [a, b] of pairs) {
    for (const i of [a, b]) {
      assert.equal(await card(i).getAttribute("data-face"), "back");
      if (touch) await card(i).tap();
      else await card(i).click();
    }
    assert.equal(await card(a).getAttribute("data-face"), "matched");
  }
  assert.equal(await page.locator('[data-face="matched"]').count(), pairs.length * 2);
  assert.equal(await page.textContent("[data-du-start]"), "Rejouer");
}
async function start() {
  await page.click("[data-du-start]");
  await ready();
  assert.ok((await read()).cards.every((c) => c.face === "back" && c.label === null));
  return positions();
}
async function miss(pairs) {
  const [a, b] = pairs;
  await card(a[0]).click();
  assert.equal(await card(a[0]).getAttribute("aria-disabled"), "true");
  await card(a[0]).press("Enter");
  assert.equal((await read()).tries, 0);
  await card(b[0]).click();
  assert.ok((await read()).miss);
  await page.evaluate(() => window.advanceTime(1800));
  assert.deepEqual((await read()).open, []);
}
try {
  await open();
  await page.goto(new URL("?intro=0", base).href);
  await page.click(".gx-welcome .gx-go-games");
  await page.click('[data-collection="all"]');
  await page.click('[data-course-id="archive-duo"]');
  await ready();
  await shot("menu");
  await page.click("[data-du-help]");
  await page.click("[data-du-close]");
  for (const [world, size] of Object.entries(sizes)) {
    await page.selectOption("[data-du-deck]", world);
    await ready();
    await shot(world + "-gallery");
    const pairs = await start();
    assert.equal(pairs.length, size);
    await shot(world + "-backs");
    await miss(pairs);
    await solve(pairs);
    const state = await read();
    assert.equal(state.done, true);
    assert.equal(state.best, size + 1);
    assert.equal(state.turn, 0);
    assert.equal(state.pairs, size);
    runs.push(state);
    await shot(world + "-win");
    console.log("PASS solo", world, state.best);
    await save(world);
    await page.goto(new URL("?app=duo", base).href);
    await ready();
  }
  await page.click("[data-du-mode]");
  await ready();
  const duel = await start();
  assert.ok((await read()).duel);
  await miss(duel);
  assert.equal((await read()).turn, 1);
  await solve(duel);
  const winner = await read();
  assert.deepEqual(winner.scores, [0, 4]);
  assert.match(await page.innerText(".gx-duo [role=status]"), /Joueur 2 gagne/);
  await shot("duel");
  await start();
  assert.equal((await read()).tries, 0);
  await card(0).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  assert.deepEqual((await read()).open, [1]);
  await page.click("[data-du-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  for (const world of Object.keys(sizes).reverse()) {
    const previous = path.join(artifacts, "duo-" + world + ".json");
    const chooser = page.waitForEvent("filechooser");
    const action = page.locator("[data-studio-action=import]");
    if (!(await action.isVisible())) await page.locator(".gx-studio-file summary").click();
    await action.click();
    await (await chooser).setFiles(previous);
    await page.waitForFunction((id) => window.__GRAPHYSX__.state().world.id === id, "dominus-duo-" + world);
    assert.deepEqual(
      canonicalScene(await sceneDocument(page)),
      canonicalScene(JSON.parse(await readFile(previous, "utf8"))),
    );
  }
  await browser.close();
  await open(true);
  for (const [width, height, world] of [
    [390, 844, "port"],
    [320, 640, "village"],
    [844, 390, "camp"],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(new URL("?app=duo&deck=" + world, base).href);
    await ready();
    assert.equal((await read()).best, sizes[world] + 1);
    await page.locator("[data-du-start]").tap();
    await ready();
    for (const b of await page.locator(".gx-duo button:visible").all()) {
      const box = await b.boundingBox();
      assert.ok(
        box &&
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= width &&
          box.y + box.height <= height &&
          box.width >= 44 &&
          box.height >= 44,
        JSON.stringify(box),
      );
    }
    await shot("touch-" + width);
    await solve(await positions(), true);
    assert.equal((await read()).best, sizes[world]);
    await shot("touch-win-" + width);
  }
  assert.deepEqual(errors, []);
  await writeFile(
    path.join(artifacts, "duo-result.json"),
    JSON.stringify({ base, runs, winner, saves, reimport: true, touch: true, errors }, null, 2),
  );
  console.log("PASS local duel, imports, records, keyboard and touch");
} catch (error) {
  console.error(errors.slice(0, 5));
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await browser?.close();
  await rm(profile, { recursive: true, force: true });
}
