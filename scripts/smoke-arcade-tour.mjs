import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/arcade-tour");
await mkdir(artifacts, { recursive: true });
const profile = await mkdtemp(path.join(tmpdir(), "gx-arcade-tour-"));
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
const shot = (name) => page.screenshot({ path: path.join(artifacts, "arcade-tour-" + name + ".png") });
import { play as drive } from "./impact-route-driver.mjs";
import { play as deliver } from "./harbor-route-driver.mjs";
const read = () => page.evaluate(() => JSON.parse(window.render_game_to_text()).application);
const ready = () => page.locator(".gx-arcade:not([hidden])").waitFor();
async function enter(id, fromGo = false) {
  await page.click(fromGo ? "[data-ar-go]" : `[data-ar-leg="${id}"]`);
  await page.waitForFunction((id) => {
    const app = JSON.parse(window.render_game_to_text()).application;
    return app.stage === id && app.game?.ready;
  }, id);
}
async function fly() {
  await page.click("[data-sl-start]");
  const end = await page.evaluate(() => {
    let s = window.advanceTime(0).game;
    for (let i = 0; i < 900 && !s.done; i++) {
      const dx = s.next.x - s.position[0] - s.vx * 0.075,
        dy = s.next.y - s.position[1] - s.vy * 0.075;
      const keys = [];
      if (Math.abs(dx) > 0.26) keys.push(dx > 0 ? "ArrowRight" : "ArrowLeft");
      if (Math.abs(dy) > 0.26) keys.push(dy > 0 ? "ArrowUp" : "ArrowDown");
      const send = (type) => keys.forEach((code) => window.dispatchEvent(new KeyboardEvent(type, { code })));
      send("keydown");
      s = window.advanceTime(50).game;
      send("keyup");
    }
    return s;
  });
  assert.ok(end.won);
}
async function pairs() {
  await page.click("[data-du-start]");
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).application.game?.cards?.length > 0);
  const cards = await page.evaluate(() => {
    const groups = {};
    window.__GRAPHYSX__
      .query({ tag: "duo-card" })
      .sort((a, b) => a.id.localeCompare(b.id))
      .forEach((c, i) => (groups[c.asset.id] ??= []).push(i));
    return Object.values(groups).flat();
  });
  for (const i of cards) await page.click('[data-du-card="' + i + '"]');
  assert.ok((await read()).game.done);
}
async function shotAt(index) {
  const [angle, power] = [
    [-4, 65],
    [-10, 55],
    [10, 50],
  ][index];
  await page.locator(".os-controls input").nth(0).fill(String(angle));
  await page.locator(".os-controls input").nth(1).fill(String(power));
  await page.evaluate(() => {
    document.querySelector("[data-os-fire]").click();
    window.advanceTime(7200);
  });
  assert.equal((await read()).game.phase, "won");
}
async function match() {
  const result = await page.evaluate(() => {
    document.querySelector("[data-rb-start]").click();
    const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
    let s = window.advanceTime(0).game;
    for (let i = 0; i < 7000 && !s.done; i++) {
      const dx = s.puck.x - s.pads[0] + 0.4,
        code = dx > 0 ? "ArrowRight" : "ArrowLeft";
      if (Math.abs(dx) > 0.4) key("keydown", code);
      s = window.advanceTime(25).game;
      key("keyup", code);
    }
    return s;
  });
  assert.equal(result.score[0], 5);
  return result.score;
}
const route = ["UU", "LLDDRUURRDLULDD", "DDRRUULRUULDRDDDLLLUUURRLDDRURDUUDLLURURD"];
const stages = [
  ["sillage", "sl", fly],
  [
    "decale",
    "dc",
    async (i) => {
      for (const c of route[i])
        await page.keyboard.press({ L: "ArrowLeft", R: "ArrowRight", U: "ArrowUp", D: "ArrowDown" }[c]);
    },
  ],
  ["impact", "ip", (i) => drive(page, ["towers", "banks", "bridge"][i], true)],
  ["duo", "du", pairs],
  ["fronde", "os", shotAt],
  ["harbor", "sea", (i) => deliver(page, ["bay", "wreck", "convoy"][i], true)],
  ["rebond", "rb", match],
];
try {
  await open();
  await page.goto(new URL("?intro=0", base).href);
  await page.click(".gx-go-games");
  await page.locator('[data-course-id="arcade-tour"]').waitFor();
  assert.equal(await page.locator('[data-course-id="arcade-tour"]').count(), 1);
  await shot("entry");
  await page.click('[data-course-id="arcade-tour"]');
  await ready();
  await shot("start");
  assert.equal((await read()).progress[0].count, 0);
  await enter("decale");
  await page.click("[data-dc-home]");
  await ready();
  assert.equal((await read()).progress[0].count, 0);
  for (let cup = 0; cup < 3; cup++) {
    assert.equal((await read()).cup, cup + 1);
    for (const [id, tag, play] of stages) {
      await enter(id, cup === 0);
      const s = (await read()).game;
      assert.equal(s.id, id);
      const result = await play(cup);
      if (id === "rebond") assert.ok(result[0] - result[1] >= cup + 1, JSON.stringify(result));
      await page.click("[data-" + tag + "-home]");
      await ready();
      const score = (await read()).progress[cup];
      assert.equal(
        await page.getAttribute('[data-ar-leg="' + id + '"]', "data-done"),
        "true",
        JSON.stringify(score),
      );
      runs.push({ cup: cup + 1, id, score });
      console.log("PASS", cup + 1, id, score.count);
      if (cup === 0 && id === "decale") {
        await browser.close();
        await open();
        await page.goto(new URL("?app=arcade", base).href);
        await ready();
        assert.equal((await read()).progress[0].count, 2);
        await shot("cold");
      }
    }
    assert.ok((await read()).progress[cup].won);
    await shot("cup-" + (cup + 1));
    if (cup < 2) await page.click("[data-ar-go]");
  }
  await browser.close();
  await open(true);
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(new URL("?app=arcade", base).href);
    await ready();
    assert.ok((await read()).progress.every((c) => c.won));
    await page.tap(".gx-arcade nav button:nth-child(2)");
    assert.equal((await read()).cup, 2);
    assert.ok(
      await page.evaluate(() => {
        const p = document.querySelector(".gx-arcade");
        return p.scrollWidth <= innerWidth && [...p.querySelectorAll("button")].every((b) => b.offsetHeight >= 44);
      }),
    );
    await shot("touch-" + width);
    await page.tap("[data-ar-leg=decale]");
    await page.locator("[data-dc-home]").waitFor();
    assert.equal((await read()).game.board, 5);
    await page.tap("[data-dc-home]");
  }
  await page.tap("[data-ar-leg=sillage]");
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).application.game?.ready);
  const scene = await sceneDocument(page);
  await page.tap("[data-sl-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.equal((await sceneDocument(page)).id, scene.id);
  saves.push(scene.id);
  assert.deepEqual(errors, []);
  await writeFile(
    path.join(artifacts, "arcade-tour-result.json"),
    JSON.stringify({ base, runs, saves, touch: true, errors }, null, 2),
  );
  console.log("PASS three cups, cold restart, touch and Studio");
} catch (error) {
  console.error(errors.slice(0, 5));
  await shot("failure").catch(() => {});
  throw error;
} finally {
  await browser?.close();
  await rm(profile, { recursive: true, force: true });
}
