import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { launchPersistentSmokeContext, applySmokeTimeout } from "./smoke-harness.mjs";
import { enterCompleteStudio, namedSave, canonicalScene, sceneDocument, drawStudio } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4274/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/ballz-2011");
await fs.mkdir(output, { recursive: true });
const profile = await fs.mkdtemp(path.join(output, "level0-profile-"));
const id = "ballz-2011-level0";
const errors = [], proof = { base, errors };
let context, page;
async function open() {
  context = await launchPersistentSmokeContext(profile, { viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  page = applySmokeTimeout(await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
}
const shot = name => page.screenshot({ path: path.join(output, "ballz-2011-" + name + ".png") });
const ready = () => page.waitForFunction(() => {
  const app = JSON.parse(window.render_game_to_text?.() ?? "{}").application;
  return app?.selected === "ballz-2011-level0" && app.ready && app.phase === "menu";
});
const freeze = async () => {
  await page.evaluate(() => window.__GRAPHYSX__.pause(true));
  await page.locator(".gx-bz-source-hud").waitFor();
  await drawStudio(page);
};
const step = async seconds => {
  await page.evaluate(t => {
    const a = window.__GRAPHYSX__, h = window.__GRAPHYSX_HOST__;
    if (t) { const result = a.step(t); if (!result.ok) throw Error(result.error); }
    h.requestRender();
  }, seconds);
  await drawStudio(page);
};
async function chase(fov) {
  const state = await page.evaluate(() => {
    const a = window.__GRAPHYSX__, h = window.__GRAPHYSX_HOST__;
    const subject = h.world.getEntityObject(a.rules.get().subjectId);
    return { ball: subject.position.toArray(), camera: h.camera.position.toArray(), target: h.orbitTarget.toArray(),
      fov: h.camera.fov, phase: a.rules.status().phase, lap: a.rules.status().lap,
      hud: document.querySelector(".gx-bz-status").textContent };
  });
  assert.equal(state.phase, "running");
  assert.equal(state.lap, 0);
  assert.equal(await page.evaluate(() => window.__GRAPHYSX_HOST__.scene.children.filter(o => o.name.startsWith("BallZ 2011 ·")).length), 2);
  assert.equal(state.fov, fov);
  assert.equal(state.hud, "X = White, Y = Green, Z = Red  ·  Time of Day: 0");
  for (const [axis, offset] of [0,25,50].entries()) {
    assert.ok(Math.abs(state.target[axis] - state.ball[axis]) < 1e-4, JSON.stringify(state));
    assert.ok(Math.abs(state.camera[axis] - state.ball[axis] - offset) < 1e-4, JSON.stringify(state));
  }
  return state;
}
try {
  await open();
  await page.goto(new URL("?app=native-games&intro=0", base).href);
  await page.locator("[data-ng-play]:enabled").waitFor();
  await page.selectOption("[data-ng-profile]", id);
  await ready();
  await shot("overview");
  const doc = await sceneDocument(page);
  for (const field of ["timer", "scoring", "finish", "laps", "collectibles"]) assert.equal(doc.rules[field], undefined);
  assert.equal(doc.rules.completion, "manual");
  assert.equal(doc.entities.filter(e => e.tags?.includes("reference-ring")).length, 100);
  proof.surfaces = await page.evaluate(() => window.__GRAPHYSX__.query({ tag: "static-track" }).map(e =>
    [e.id, e.physics.collider.effective, e.physics.collider.vertexCount, e.physics.collider.triangleCount]).sort());
  assert.deepEqual(proof.surfaces, [["ballz-2011-station-v1","trimesh",64,28],["ballz-2011-track-v1","trimesh",100,92]]);
  const sceneFov = await page.evaluate(() => window.__GRAPHYSX_HOST__.camera.fov);
  await page.click("[data-ng-entry]");
  await drawStudio(page);
  proof.entry = await page.evaluate(() => window.__GRAPHYSX_HOST__.camera.position.toArray());
  assert.ok(proof.entry.every((n,i) => Math.abs(n-[0,100,150][i]) < .01), JSON.stringify(proof.entry));
  assert.equal(await page.evaluate(() => window.__GRAPHYSX_HOST__.camera.fov), 45);
  assert.deepEqual(await page.evaluate(() => window.__GRAPHYSX_HOST__.orbitTarget.toArray()), [0,5,0]);
  await page.click("[data-ng-frame]");
  assert.equal(await page.evaluate(() => window.__GRAPHYSX_HOST__.camera.fov), sceneFov);
  await page.click("[data-ng-entry]");
  await page.click("[data-ng-play]");
  await freeze();
  proof.initial = await chase(45);
  await page.keyboard.down("ArrowUp");
  await step(.2);
  await page.keyboard.up("ArrowUp");
  const spin = await page.evaluate(() => window.__GRAPHYSX__.query({ ids: ["level0-shell"] })[0].physics.angularVelocity);
  assert.ok(Math.hypot(...spin) > 1);
  await step(2.4);
  proof.rolling = await chase(45);
  assert.ok(proof.rolling.ball[1] < 15 && proof.rolling.ball[1] > -12, JSON.stringify(proof.rolling));
  await shot("chase");
  await page.keyboard.press("c");
  await step(.2);
  await page.keyboard.press("c");
  await step(.2);
  await chase(45);
  // Hold the real drive control through the entire run, including the lip
  // separating the track and station. Neither mesh should trigger a win.
  await page.keyboard.down("ArrowUp");
  for (let i = 0; i < 10; i++) await step(2);
  proof.slope = await chase(45);
  assert.ok(proof.slope.ball[0] < -60 && proof.slope.ball[1] < -5, JSON.stringify(proof.slope));
  await shot("descent");
  for (let i = 0; i < 5; i++) await step(2);
  await page.keyboard.up("ArrowUp");
  proof.station = await chase(45);
  assert.ok(proof.station.ball[0] < -300 && Math.abs(proof.station.ball[1] + 74.39) < .3, JSON.stringify(proof.station));
  await shot("station");
  await page.keyboard.press("Escape");
  await page.click("[data-gx-pause-action=restart]");
  await ready();
  assert.equal(await page.evaluate(() => window.__GRAPHYSX_HOST__.camera.fov), sceneFov);
  assert.deepEqual((await sceneDocument(page)).rules.spawn.position, [0,50,0]);
  assert.equal(await page.evaluate(() => window.__GRAPHYSX_HOST__.scene.children.filter(o => o.name.startsWith("BallZ 2011 ·")).length), 0);
  await page.setViewportSize({width:390,height:844});
  await page.click("[data-ng-play]");
  await freeze();
  await page.selectOption(".gx-bz-control-mode", "touch");
  const up = page.locator(".gx-bz-touch-up");
  await up.hover();
  await page.mouse.down();
  await step(.2);
  await page.mouse.up();
  const mobileSpin = await page.evaluate(() => window.__GRAPHYSX__.query({ ids: ["level0-shell"] })[0].physics.angularVelocity);
  assert.ok(Math.hypot(...mobileSpin) > 1);
  await page.locator("[data-ng-menu]").click({trial:true});
  assert.ok(await page.evaluate(() => {
    const hud = document.querySelector(".gx-bz-status").getBoundingClientRect();
    const button = document.querySelector(".gx-display-settings").getBoundingClientRect();
    return button.bottom <= hud.top || button.top >= hud.bottom;
  }));
  await step(.3);
  proof.mobile = await chase(45);
  await shot("mobile");
  await page.click("[data-ng-menu]");
  await ready();
  await page.setViewportSize({width:1280,height:800});
  await page.click("[data-ng-studio]");
  await enterCompleteStudio(page);
  const inspector = page.locator("[data-gx-game-rules]");
  await inspector.getByLabel("Champ de vision du jeu",{exact:true}).fill("53");
  await inspector.getByRole("button",{name:"Appliquer règles et caméra",exact:true}).click();
  const saved = await sceneDocument(page);
  assert.equal(saved.rules.presentation.camera.fov,53);
  await page.locator(".gx-ed-toolbar").getByRole("button",{name:"Mode simple",exact:true}).click();
  await namedSave(page, "BallZ 2011 · Essai");
  const url = page.url();
  await context.close();
  await open();
  await page.goto(url);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(() => window.__GRAPHYSX__?.exportDocument()?.id === "native-gameplay-ballz-2011-level0"
    && window.__GRAPHYSX__.query({tag:"static-track"}).every(e => e.physics.collider.effective === "trimesh"));
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(saved));
  await page.click("[data-studio-action=test]");
  await freeze();
  await step(.4);
  proof.cold = await chase(53);
  await shot("cold");
  assert.deepEqual(errors, []);
  await fs.writeFile(path.join(output,"ballz-2011.json"),JSON.stringify({passed:true,...proof},null,2));
  console.log("PASS Level 0 physical meshes, free drive, camera, restart, touch and cold Studio replay");
} catch (error) {
  console.error(JSON.stringify(proof));
  if (page && !page.isClosed()) await shot("failure").catch(()=>{});
  throw error;
} finally { await context?.close(); }
