import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { launchPersistentSmokeContext, applySmokeTimeout } from "./smoke-harness.mjs";
import { canonicalScene, namedSave, sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4196/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/arduino-intro");
await fs.mkdir(output, { recursive: true });
const profile = await fs.mkdtemp(path.join(output, "profile-"));
const errors = [];
let context, page;
const openBrowser = async () => {
  context = await launchPersistentSmokeContext(profile, { viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  page = applySmokeTimeout(context.pages()[0] ?? await context.newPage());
  page.on("pageerror", e => errors.push(String(e)));
};
const ready = (selected, phase = "menu") => page.waitForFunction(({ selected, phase }) => {
  const app = JSON.parse(window.render_game_to_text?.() ?? "{}").application;
  return app?.ready && app.selected === selected && app.phase === phase;
}, { selected, phase });
const shot = name => page.screenshot({ path: path.join(output, name + ".png") });
const click = key => page.click(`.gx-ng-intro [data-${key}]`);
const preview = async (index, sky, humans, score) => {
  assert.equal(await page.locator(".gx-ng-intro [data-level]").innerText(), `Niveau ${index} · ${sky}`);
  const stats = await page.locator(".gx-ng-intro [data-stats]").innerText();
  assert.ok(stats.includes(`3 tours · ${humans} humain`) && stats.endsWith(score), stats);
  const img = page.locator(".gx-ng-intro img");
  await img.evaluate(image => image.decode());
  assert.equal(await img.getAttribute("src"), `/assets/references/screenShotLevel${index}.png`);
};
const back = async () => {
  await page.keyboard.press("n");
  await ready("arduino-intro");
};

try {
  await openBrowser();
  await page.goto(new URL("?app=native-games&profile=arduino-intro&intro=0", base).href);
  await ready("arduino-intro");
  await preview(1, "ClearBlue", 0, "29815.1465");
  await page.keyboard.press("n");
  assert.equal((await sceneDocument(page)).id, "archive-native-intro");
  await click("prev");
  await preview(3, "NightSky", 0, "158507.313");
  await click("next");
  await preview(1, "ClearBlue", 0, "29815.1465");
  await click("next");
  await preview(2, "LostValley", 10, "122428.984");
  await shot("level2");
  for (const index of [2, 3, 1]) {
    await click("capture");
    await ready("arduino-level" + index, "playing");
    assert.equal((await sceneDocument(page)).rules.presentation.sourceId, "arduino-level" + index);
    await page.locator(".gx-bz-source-hud").waitFor();
    await back();
    await click("next");
  }
  await page.keyboard.press("z");
  assert.match(await page.locator("[data-launch]").innerText(), /Math/);
  await click("capture");
  await ready("math-csharp");
  const math = (await sceneDocument(page)).entities.find(e => e.id === "native-molecules");
  assert.equal(math.formula.lanes * math.formula.perLane, 10000);
  await page.click("[data-ng-play]");
  await ready("math-csharp", "playing");
  const camera = page.locator(".gx-bz-source-hud [aria-pressed]");
  const position = () => page.evaluate(() => window.__GRAPHYSX_HOST__.camera.position.toArray());
  await page.waitForFunction(() => window.__GRAPHYSX_HOST__.camera.position.z === -250);
  const fixed = await position();
  await page.keyboard.press("c");
  assert.equal(await camera.getAttribute("aria-pressed"), "true");
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction(() => window.__GRAPHYSX_HOST__.camera.position.z > -249);
  await page.keyboard.up("ArrowUp");
  await page.keyboard.down("ShiftRight");
  await page.waitForFunction(() => window.__GRAPHYSX_HOST__.camera.position.y > 100);
  await page.keyboard.up("ShiftRight");
  const beforeDrag = await page.evaluate(() => window.__GRAPHYSX_HOST__.camera.quaternion.toArray());
  await page.mouse.move(700, 450);
  await page.mouse.down();
  await page.mouse.move(730, 465, { steps: 4 });
  await page.mouse.up();
  assert.notDeepEqual(await page.evaluate(() => window.__GRAPHYSX_HOST__.camera.quaternion.toArray()), beforeDrag);
  await camera.click();
  await page.waitForFunction(() => window.__GRAPHYSX_HOST__.camera.position.z === -250);
  assert.deepEqual(await position(), fixed);
  await shot("math-fixed");
  await back();
  await click("switch");
  assert.match(await page.locator("[data-launch]").innerText(), /BallZ/);
  await click("switch");
  assert.match(await page.locator("[data-launch]").innerText(), /Math/);
  await click("switch");
  for (const [width, height] of [[390, 844], [320, 760], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.locator("[data-launch]").scrollIntoViewIfNeeded();
    const fit = await page.evaluate(() => {
      const card = document.querySelector(".gx-ng-card");
      const button = document.querySelector("[data-launch]").getBoundingClientRect();
      return card.scrollWidth <= card.clientWidth && button.top >= 0 && button.bottom <= innerHeight;
    });
    assert.ok(fit, "ArduinoGUI picker fits at " + width);
    await shot("intro-" + width);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.click("[data-ng-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const edit = await page.evaluate(() => window.__GRAPHYSX__.update("intro-sprite", {
    transform: { position: [19, 3, 20], rotationDegrees: [0, 0, 30] },
  }));
  assert.ok(edit.ok);
  const scene = await sceneDocument(page);
  await namedSave(page, "ArduinoGUI · panneau");
  const url = page.url();
  await context.close();
  await openBrowser();
  await page.goto(url);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(() => window.__GRAPHYSX__?.exportDocument().id === "archive-native-intro");
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(scene));
  await page.waitForFunction(() => window.__GRAPHYSX_HOST__.world.getEntityObject("intro-sprite")?.material?.[0].map?.image?.width === 32);
  await shot("studio-cold");
  assert.deepEqual(errors, []);
  console.log("ArduinoGUI: three captures and races, Math C#, responsive picker and cold Studio save passed");
} finally {
  await context?.close();
}
