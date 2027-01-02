import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchSmokeBrowser } from "./smoke-harness.mjs";
import { namedSave, sceneDocument, canonicalScene } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const artifacts = process.env.SMOKE_ARTIFACTS || path.resolve("output/playwright/cubx-atmel");
await mkdir(artifacts, { recursive: true });
const sourceBytes = await readFile(new URL("../public/assets/ports/archive-cubx-atmel.json", import.meta.url), "utf8");
const source = JSON.parse(sourceBytes), browser = await launchSmokeBrowser(), receipts = [];
const state = page => page.evaluate(() => JSON.parse(window.render_game_to_text()).application);
const draw = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const clickPaused = (page, selector) => page.locator(selector).evaluate(button => { button.click(); window.__GRAPHYSX__.pause(true); });
const step = async (page, seconds) => { await page.evaluate(seconds => window.__GRAPHYSX__.step(seconds), seconds); await draw(page); };
const capture = (page, name) => page.screenshot({ path: path.join(artifacts, name + ".png") });
function errorsFor(page) {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("response", r => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  return errors;
}
async function open(page, query = "?app=cubx&view=atmel") {
  await page.goto(new URL(query, base).href, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text?.() || "{}").application?.ready);
  assert.equal((await state(page)).application, "cubx-atmel");
}
const rigSnapshot = page => page.evaluate(() => {
  const world = window.__GRAPHYSX_HOST__.world, visible = object => { for (; object; object = object.parent) if (!object.visible) return false; return true; };
  return window.__GRAPHYSX__.query({ tag: "atmel-source-mesh" }).filter(e => visible(world.getEntityObject(e.id))).map(e => e.id);
});
const openMatrices = page => page.evaluate(() => window.__GRAPHYSX__.query({ tag: "atmel-actor-open" }).map(entity => {
  const object = window.__GRAPHYSX_HOST__.world.getEntityObject(entity.id); object.updateWorldMatrix(true, false);
  return [entity.id, object.matrixWorld.toArray()];
}));
async function assertStudioFramed(page) {
  await page.waitForFunction(() => window.__GRAPHYSX__.state()?.entities.filter(e => e.type === "model").every(e => e.asset?.status === "ready"));
  await draw(page);
  const bounds = await page.evaluate(() => {
    const host = window.__GRAPHYSX_HOST__, points = [], root = host.world.getEntityObject("atmel-controls");
    root.updateWorldMatrix(true, true);
    root.traverseVisible(object => {
      if (!object.isMesh) return; object.geometry.computeBoundingBox(); const box = object.geometry.boundingBox;
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) { const p = object.localToWorld(object.position.clone().set(x, y, z)).project(host.camera); points.push([(p.x + 1) * innerWidth / 2, (1 - p.y) * innerHeight / 2]); }
    });
    const get = selector => document.querySelector(selector).getBoundingClientRect();
    return { minX: Math.min(...points.map(p => p[0])), maxX: Math.max(...points.map(p => p[0])), minY: Math.min(...points.map(p => p[1])), maxY: Math.max(...points.map(p => p[1])), left: get(".gx-studio-objects").right, right: get(".gx-studio-inspector").left, top: Math.max(get(".gx-studio-header").bottom, get(".gx-studio-tools").bottom), height: innerHeight };
  });
  assert.ok([bounds.minX, bounds.maxX, bounds.minY, bounds.maxY].every(Number.isFinite), "the native Studio composition is actually rendered");
  assert.ok(bounds.minX > bounds.left + 8 && bounds.maxX < bounds.right - 8 && bounds.minY > bounds.top + 8 && bounds.maxY < bounds.height - 8, "Studio fits the loaded native composition within its own clear viewport: " + JSON.stringify(bounds));
  return bounds;
}
async function frameBounds(page, ids) {
  return page.evaluate(ids => {
    const host = window.__GRAPHYSX_HOST__, rect = host.renderer.domElement.getBoundingClientRect(), points = [];
    const visible = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    for (const id of ids) host.world.getEntityObject(id)?.traverse(o => {
      if (!o.isMesh || !visible(o)) return;
      o.geometry.computeBoundingBox(); const box = o.geometry.boundingBox;
      for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
        const p = o.localToWorld(o.position.clone().set(x, y, z)).project(host.camera);
        points.push([(p.x + 1) * rect.width / 2, (1 - p.y) * rect.height / 2]);
      }
    });
    const card = document.querySelector(".gx-cubz-card").getBoundingClientRect(), header = document.querySelector(".gx-cubz-header").getBoundingClientRect();
    return { minX: Math.min(...points.map(p => p[0])), maxX: Math.max(...points.map(p => p[0])), minY: Math.min(...points.map(p => p[1])), maxY: Math.max(...points.map(p => p[1])), card: { left: card.left, top: card.top }, headerBottom: header.bottom, width: innerWidth, height: innerHeight };
  }, ids);
}
function assertUnobscured(bounds, label) {
  assert.ok([bounds.minX, bounds.maxX, bounds.minY, bounds.maxY].every(Number.isFinite), `${label}: native geometry is actually rendered`);
  assert.ok(bounds.minX >= 5 && bounds.maxX <= bounds.width - 5, `${label}: subject stays within canvas width`);
  assert.ok(bounds.minY >= bounds.headerBottom + 8, `${label}: subject clears the header`);
  if (bounds.card.left < bounds.width * .15) assert.ok(bounds.maxY <= bounds.card.top - 8, `${label}: subject clears the bottom card`);
  else assert.ok(bounds.maxX <= bounds.card.left - 8 && bounds.maxY <= bounds.height - 70, `${label}: subject clears the side card and caption`);
}
async function exerciseWelcome(page) {
  const clickMesh = async id => {
    const bounds = await frameBounds(page, [id]);
    const x = (bounds.minX + bounds.maxX) / 2, y = (bounds.minY + bounds.maxY) / 2;
    await page.mouse.click(x, y);
  };
  const effects = () => page.evaluate(() => window.__GRAPHYSX__.query({ tag: "atmel-system-effect" })
    .map(entity => entity.emitter).sort((a, b) => a.preset.localeCompare(b.preset)));
  await clickMesh("atmel-system");
  await page.evaluate(() => window.__GRAPHYSX__.pause(true));
  await step(page, .75);
  const burst = await effects();
  assert.deepEqual(burst.map(e => e.liveParticles), [10, 64, 8]);
  assert.equal((await state(page)).playingEffect, true);
  await capture(page, "native-system-burst");
  await step(page, 4);
  assert.ok((await effects()).every(e => e.completed && e.liveParticles === 0));
  assert.equal((await state(page)).playingEffect, false);
  await clickPaused(page, "[data-atmel-system]");
  await step(page, .2);
  const replay = await effects();
  assert.ok(replay.every((e, i) => e.seed !== burst[i].seed && e.liveParticles > 0));
  await step(page, 4);
  await page.click('[data-atmel-view="notes"]');
  await draw(page);
  assertUnobscured(await frameBounds(page, ["note-add-0"]), "note button");
  await clickMesh("note-add-0");
  const count = () => page.locator("[data-atmel-note-count]").innerText();
  assert.equal(await count(), "1 / 50 plaques");
  await page.click("[data-atmel-add-note]");
  assert.equal(await count(), "2 / 50 plaques");
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.undo().ok), true);
  await draw(page);
  assert.equal(await count(), "1 / 50 plaques");
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.redo().ok), true);
  await draw(page);
  assert.equal(await count(), "2 / 50 plaques");
  await capture(page, "native-notes");
  assert.deepEqual((await state(page)).notes, { active: 2, capacity: 50 });
  await page.setViewportSize({ width: 390, height: 844 });
  await draw(page);
  assertUnobscured(await frameBounds(page, ["atmel-notes"]), "mobile notes");
  await capture(page, "native-notes-390");
  await page.setViewportSize({ width: 1440, height: 960 });
  receipts.push({ systemBurst: burst.map(e => e.liveParticles), replay: true, notes: 2 });
}
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" });
  const page = applySmokeTimeout(await context.newPage()), errors = errorsFor(page);
  // Reach the restored family from the existing archive destination, without duplicating its gallery card.
  await page.clock.setFixedTime(new Date("2026-01-01T07:30:00"));
  await page.goto(new URL("?intro=0", base).href, { waitUntil: "domcontentloaded" });
  await page.locator(".gx-go-archive").click(); await page.locator(".gx-shelf-search").fill("Atmel");
  await page.locator('[data-scene-id="archive-cubz-menu"]').click();
  await page.locator(".gx-cubz-atmel-link").click();
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text?.() || "{}").application?.ready);
  assert.equal((await state(page)).application, "cubx-atmel"); assert.equal((await state(page)).phase, "idle");
  assert.equal(await page.locator("[data-atmel-choice]").count(), 8);
  const delay = page.locator("[data-atmel-idle]");
  assert.equal(await delay.inputValue(),"0");
  const camera = () => page.evaluate(() => window.__GRAPHYSX_HOST__.camera.position.toArray());
  await delay.selectOption("1");
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).application.idleView === "fixed");
  const fixed = await camera();
  const offset = await page.evaluate(() => {
    const h = window.__GRAPHYSX_HOST__;
    return h.camera.position.clone().sub(h.orbitTarget).toArray();
  });
  assert.ok(Math.hypot(offset[0]-29.885841,offset[1]-15,offset[2]+2.6146722)<.0001);
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).application.idleView === "fixed", null, {polling:"raf"});
  await draw(page);
  assert.deepEqual(await camera(), fixed);
  assertUnobscured(await frameBounds(page, ["atmel-machine"]), "native idle view");
  await capture(page, "native-idle-view");
  await page.mouse.move(80,200);
  assert.equal((await state(page)).idleView,null);
  await delay.selectOption("web-1");
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).application.orbiting);
  const from = await camera();
  await page.waitForFunction(start => window.__GRAPHYSX_HOST__.camera.position.toArray().some((v,i)=>Math.abs(v-start[i])>.15),from);
  await page.mouse.move(90,200);
  assert.equal((await state(page)).orbiting,false);
  await delay.selectOption("0");
  receipts.push({nativeIdleView:true, idleOrbit:true, pointerWake:true});
  const doc = await sceneDocument(page);
  assert.equal(doc.entities.filter(e => e.tags?.includes("atmel-source-mesh")).length, 184);
  assert.equal(doc.entities.filter(e => e.tags?.includes("atmel-native-digit")).length, 20);
  assert.equal(doc.entities.filter(e => e.tags?.includes("atmel-source-click")).length, 8);
  assert.equal((await rigSnapshot(page)).length, 0, "the idle rig is the original static TVM");
  for (let choice = 1; choice <= 8; choice++) {
    await clickPaused(page, `[data-atmel-choice="${choice}"]`);
    assert.equal((await state(page)).choice, choice);
    assert.equal((await state(page)).phase, choice === 1 ? "opening" : "rotating");
    assert.equal((await rigSnapshot(page)).length, 23, "exactly one complete actor replaces the closed TVM");
    await step(page, 1.2); assert.equal((await rigSnapshot(page)).length, 23);
    await page.locator("[data-atmel-skip]").click(); await draw(page);
    assert.equal((await state(page)).phase, "opened"); assert.equal((await rigSnapshot(page)).length, 23);
    assert.equal(await page.locator("[data-atmel-inside]").isVisible(), true);
    if ([1, 8].includes(choice)) await capture(page, `native-cube-${choice}-opened`);
    const beforeClose = await openMatrices(page);
    await clickPaused(page, "[data-atmel-close]"); assert.equal((await state(page)).phase, "closing");
    const afterClose = new Map(await openMatrices(page));
    assert.ok(beforeClose.every(([id, matrix]) => matrix.every((value, i) => Math.abs(value - afterClose.get(id)[i]) < 1e-5)), "pausing at the reverse clip's first key cannot snap the petals closed");
    await step(page, 20); assert.equal((await state(page)).phase, "idle"); assert.equal((await rigSnapshot(page)).length, 0);
  }
  await clickPaused(page, "[data-atmel-saver]"); await step(page, 1.7);
  const waitingRotation = await page.evaluate(() => window.__GRAPHYSX__.query({ ids: ["atmel-machine"] })[0].rotationDegrees);
  await clickPaused(page, '[data-atmel-choice="8"]'); assert.equal((await state(page)).phase, "aligning");
  const alignedRotation = await page.evaluate(() => window.__GRAPHYSX__.query({ ids: ["atmel-machine"] })[0].rotationDegrees);
  assert.ok(Math.hypot(...alignedRotation.map((v, i) => v - waitingRotation[i])) < 1e-5, "waiting must not snap when a cube is selected");
  await step(page, 20); assert.equal((await state(page)).phase, "opened");
  await page.locator("[data-atmel-reset]").click();
  // Real pointer hit on the native hidden front selection volume.
  const click = await page.evaluate(() => { const host = window.__GRAPHYSX_HOST__, object = host.world.getEntityObject("atmel-click-1"), p = object.localToWorld(object.position.clone().set(25, 25, 25)).project(host.camera); return { x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 }; });
  await page.mouse.click(click.x, click.y); await page.evaluate(() => window.__GRAPHYSX__.pause(true));
  assert.equal((await state(page)).choice, 1, "the original outer click mesh is usable through the shared canvas");
  await page.locator("[data-atmel-reset]").click();
  for (const viewport of [{ width: 1440, height: 960 }, { width: 390, height: 844 }, { width: 320, height: 740 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport); await page.locator('[data-atmel-view="menu"]').click(); await page.locator("[data-atmel-frame]").click(); await draw(page);
    const name = viewport.width + "x" + viewport.height, bounds = await frameBounds(page, ["atmel-machine"]);
    assertUnobscured(bounds, name); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await capture(page, `native-menu-${name}`);
    await clickPaused(page, '[data-atmel-choice="8"]'); await page.locator("[data-atmel-skip]").click(); await draw(page);
    assert.equal((await state(page)).phase, "opened"); assertUnobscured(await frameBounds(page, ["atmel-machine"]), "opened " + name);
    await capture(page, `native-opened-${name}`);
    await clickPaused(page, "[data-atmel-close]"); await page.locator("[data-atmel-skip]").click(); await draw(page);
    assert.equal((await state(page)).phase, "idle");
    await page.locator('[data-atmel-view="panel"]').click(); await draw(page);
    const panelBounds = await frameBounds(page, ["atmel-controls"]); assertUnobscured(panelBounds, "panel " + name);
    assert.equal(await page.locator("[data-atmel-clock-panel]").isVisible(), true);
    await capture(page, `native-panel-${name}`); receipts.push({ viewport, bounds, panelBounds });
  }
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.locator('[data-atmel-view="overview"]').click(); await capture(page, "native-constellation");
  const atmosphere = () => page.evaluate(() => window.__GRAPHYSX_HOST__.dayNightState);
  await page.click('[data-atmel-phase="0"]');
  await draw(page);
  assert.equal((await atmosphere()).sky, "clearnight");
  assert.ok((await state(page)).paused);
  await step(page, 21.6);
  assert.equal((await atmosphere()).sky, "lostvalley");
  assert.equal((await atmosphere()).phase, .5);
  await step(page, 21.6);
  assert.equal((await atmosphere()).sky, "clearnight");
  await page.click('[data-atmel-phase="0.5"]');
  await draw(page);
  assert.equal((await atmosphere()).sky, "lostvalley");
  assert.equal(await page.evaluate(() => window.__GRAPHYSX_HOST__.world.getEntityObject("atmel-water").visible), true);
  await capture(page, "atmel-water-day");
  await page.click("[data-atmel-cycle]");
  assert.equal((await state(page)).paused, false);
  await page.click("[data-atmel-cycle]");
  assert.equal((await state(page)).paused, true);
  await exerciseWelcome(page);
  await page.locator('[data-atmel-view="panel"]').click();
  await draw(page);
  const dial = "atmel-time-light-on-controls";
  const hit = async (id, local = [0, 0, 0]) => {
    const point = await page.evaluate(({ id, local }) => {
      const host = window.__GRAPHYSX_HOST__, object = host.world.getEntityObject(id);
      const p = object.localToWorld(object.position.clone().fromArray(local)).project(host.camera);
      const rect = host.renderer.domElement.getBoundingClientRect();
      return { x: rect.left + (p.x + 1) * rect.width / 2, y: rect.top + (1 - p.y) * rect.height / 2 };
    }, { id, local });
    await page.mouse.click(point.x, point.y);
    await draw(page);
  };
  await hit(dial + "-select");
  assert.equal((await state(page)).dial, "light-on");
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.query({ ids: ["atmel-time-light-off"] })[0].visible), false);
  assertUnobscured(await frameBounds(page, [dial]), "clock controls");
  assert.ok(await page.evaluate(id => {
    let lit = false;
    window.__GRAPHYSX_HOST__.world.getEntityObject(id + "-right").traverse(object => {
      if (object.isMesh) lit = object.geometry.attributes.normal.array.some(value => Math.abs(value) > .1);
    });
    return lit;
  }, dial), "Clock arrows have usable lighting normals");
  await capture(page, "native-clock-controls");
  await hit(dial + "-right", [0, 90, 0]);
  assert.equal(await page.locator("[data-atmel-digit]").textContent(), "11:11 · chiffre 2 sur 4");
  await hit(dial + "-plus");
  assert.equal((await state(page)).clocks["light-on"], "12:11");
  await hit(dial + "-minus");
  assert.equal((await state(page)).clocks["light-on"], "11:11");
  await hit(dial + "-left", [0, 90, 0]);
  await hit(dial + "-accept");
  assert.equal((await state(page)).dial, undefined);
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.query({ ids: ["atmel-time-light-off"] })[0].visible), true);
  for (const key of ["light-off", "fan-on", "fan-off"]) {
    await page.click(`[data-atmel-edit="${key}"]`);
    await page.click('[data-atmel-action="plus"]');
    assert.equal((await state(page)).clocks[key], "21:11");
    await page.click('[data-atmel-action="minus"]');
    await page.click('[data-atmel-action="accept"]');
    assert.equal((await state(page)).clocks[key], "11:11");
  }
  const time = page.locator('[data-atmel-time="light-on"]'); await time.fill("06:45"); await time.press("Tab"); await draw(page);
  assert.equal((await state(page)).clocks["light-on"], "06:45");
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.undo().ok), true); await draw(page); assert.equal((await state(page)).clocks["light-on"], "11:11");
  const beforeTick = (await state(page)).clocks.main;
  await page.clock.setFixedTime(new Date("2026-01-01T07:29:00"));
  await page.waitForTimeout(1200); // Cross the panel's one-second civil-clock poll with redo pending.
  assert.equal((await state(page)).clocks.main, beforeTick);
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.redo().ok), true); await draw(page); assert.equal((await state(page)).clocks["light-on"], "06:45");
  await page.locator('[data-atmel-indicator="light"]').click();
  const indicators = await page.evaluate(() => window.__GRAPHYSX__.query({ tag: "atmel-local-indicator" }));
  assert.ok(indicators.find(e => e.id === "atmel-light-indicator").materialSlots.every(slot => slot.color === "#63d3a2" && slot.hasSourceMap && slot.sourceMapName.endsWith("/gold_01.jpg")));
  assert.ok(indicators.find(e => e.id === "atmel-fan-indicator").materialSlots.every(slot => slot.color === "#ffdf55"));
  assert.equal(await page.locator('[data-atmel-indicator="light"]').getAttribute("aria-pressed"), "true");
  const tryTime = async value => {
    await page.locator("[data-atmel-preview]").fill(value);
    await page.locator("[data-atmel-preview]").press("Tab"); await draw(page);
    assert.equal((await state(page)).clocks.main,value);
  };
  await tryTime("06:44");
  await page.click("[data-atmel-auto]");
  const lightOn = () => page.locator('[data-atmel-indicator="light"]').getAttribute("aria-pressed");
  assert.equal(await lightOn(),"false");
  await tryTime("06:45"); assert.equal(await lightOn(),"true");
  await tryTime("11:11"); assert.equal(await lightOn(),"false");
  await page.click("[data-atmel-clock-refresh]");
  const localMinute = () => page.evaluate(() => new Date().toTimeString().slice(0,5));
  assert.equal((await state(page)).clocks.main,await localMinute());
  await page.clock.setFixedTime(new Date("2026-01-01T07:31:00"));
  await page.waitForFunction(time => JSON.parse(window.render_game_to_text()).application.clocks.main === time, await localMinute());
  await tryTime("07:30"); assert.equal(await lightOn(),"true");
  receipts.push({ redoSurvivesTick:true, liveMinute:true, scheduleBoundaries:["06:44","06:45","11:11"] });
  await capture(page, "native-local-controls");
  await page.locator("[data-atmel-studio]").last().click(); await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await assertStudioFramed(page);
  const pose = await sceneDocument(page); assert.equal(pose.entities.length, doc.entities.length);
  assert.equal(pose.environment.dayNight.cycleSeconds, 43.2);
  assert.equal(pose.entities.find(entity => entity.id === "atmel-water").water.profile, "tv3d-selector");
  assert.equal(pose.entities.filter(entity => entity.visible && entity.tags?.includes("note-plate")).length, 2);
  assert.equal(pose.entities.filter(entity => entity.emitter?.enabled).length, 3);
  assert.equal(pose.entities.some(e => e.behaviors?.some(b => b.id?.startsWith("atmel-program-"))), false);
  assert.equal(pose.entities.find(e => e.id === "atmel-time-light-on-0").tags.includes("atmel-digit-0"), true);
  await namedSave(page, "Atmel recovered variant"); const saved = await sceneDocument(page);
  await page.reload(); await page.waitForFunction(() => JSON.parse(window.render_game_to_text?.() || "{}").studio?.savedName === "Atmel recovered variant");
  await assertStudioFramed(page);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(saved));
  await capture(page, "native-studio-saved-reloaded"); assert.deepEqual(errors, []);
  // Native bounds can arrive after the editor. A later document or camera gesture owns
  // the viewport and must cancel that pending fit before the old model response resolves.
  for (const intervention of ["world", "pointer"]) {
    const delayed = applySmokeTimeout(await context.newPage()), delayedErrors = errorsFor(delayed);
    let releaseModel; const requested = delayed.waitForRequest(request => request.url().endsWith("/archive-cubx-atmel-domotics.json"));
    await delayed.route("**/archive-cubx-atmel-domotics.json", route => new Promise(resolve => {
      releaseModel = async () => { await route.continue(); resolve(); };
    }));
    await delayed.goto(page.url(), { waitUntil: "domcontentloaded" }); await requested;
    await delayed.locator(".gx-studio-simple:not([hidden])").waitFor(); await draw(delayed);
    if (intervention === "world") {
      const created = await delayed.evaluate(() => window.__GRAPHYSX__.create({ schema: "graphysx.agent-world/v2", id: "later-framing-owner", label: "Later framing owner", entities: [{ id: "kept-frame-owner", type: "box" }] }));
      assert.equal(created.ok, true, created.error);
    }
    else { await delayed.mouse.move(700, 450); await delayed.mouse.down(); await delayed.mouse.up(); }
    await delayed.evaluate(() => window.__GRAPHYSX_HOST__.frameView([17, 18, 19], [1, 2, 3], 0));
    const heldDocument = await sceneDocument(delayed); await releaseModel(); await delayed.unroute("**/archive-cubx-atmel-domotics.json");
    await delayed.waitForFunction(() => window.__GRAPHYSX__.state()?.entities.filter(e => e.type === "model").every(e => e.asset?.status !== "loading")); await draw(delayed);
    assert.deepEqual(canonicalScene(await sceneDocument(delayed)), canonicalScene(heldDocument));
    assert.ok((await delayed.evaluate(() => window.__GRAPHYSX_HOST__.camera.position.toArray())).every((value, i) => Math.abs(value - [17, 18, 19][i]) < 1e-6), `late native bounds cannot override ${intervention} ownership`);
    assert.deepEqual(delayedErrors, []); await delayed.close();
  }
  // A world arriving during source fetch owns the host, even if it deliberately reuses the same ID.
  const race = applySmokeTimeout(await context.newPage()), raceErrors = errorsFor(race);
  let release, requested; const waiting = new Promise(resolve => { requested = resolve; });
  await race.route("**/assets/ports/archive-cubx-atmel.json", async route => { requested(); await new Promise(resolve => { release = resolve; }); await route.fulfill({ contentType: "application/json", body: sourceBytes }); });
  await race.goto(new URL("?app=cubx&view=atmel", base).href, { waitUntil: "domcontentloaded" }); await waiting;
  const foreign = { schema: "graphysx.agent-world/v2", id: "archive-cubx-atmel", label: "Owner world during loading", entities: [{ id: "owner-kept", type: "box", material: { color: "#ea923f" } }] };
  assert.equal(await race.evaluate(doc => window.__GRAPHYSX__.create(doc).ok, foreign), true); const held = await sceneDocument(race); release();
  await race.locator(".gx-atmel").waitFor({ state: "detached" }); assert.deepEqual(canonicalScene(await sceneDocument(race)), canonicalScene(held)); assert.deepEqual(raceErrors, []); await race.close();
  // Once loaded, all reset/navigation controls fence a replacement rather than overwrite it.
  await open(page);
  await page.evaluate(() => window.__GRAPHYSX_HOST__.framePath([{ position: [-6, 20, 9], target: [-12, 15, 0] }], 60));
  const replacement = await page.evaluate(doc => ({ ok: window.__GRAPHYSX__.create(doc).ok, focusing: window.__GRAPHYSX_HOST__.focusing }), { ...foreign, id: "owner-foreign-world" });
  assert.equal(replacement.ok, true); assert.equal(replacement.focusing, false, "replacement immediately cancels the old view's camera move"); await draw(page);
  const kept = await sceneDocument(page); assert.equal((await state(page)).phase, "unavailable");
  assert.equal(await page.locator("[data-atmel-reset]").isDisabled(), true);
  assert.equal(await page.locator("[data-atmel-frame]").isDisabled(), true);
  await page.evaluate(() => window.__GRAPHYSX_HOST__.frameView([17, 18, 19], [0, 0, 0], 0));
  await page.setViewportSize({ width: 1030, height: 770 }); await draw(page);
  assert.ok((await page.evaluate(() => window.__GRAPHYSX_HOST__.camera.position.toArray())).every((value, i) => Math.abs(value - [17, 18, 19][i]) < 1e-6), "old resize/media listeners cannot reframe the foreign world");
  await page.evaluate(() => window.__GRAPHYSX_HOST__.framePath([{ position: [21, 22, 23], target: [0, 0, 0] }], .2));
  await page.setViewportSize({ width: 1440, height: 960 }); await page.waitForFunction(() => !window.__GRAPHYSX_HOST__.focusing); await draw(page);
  assert.ok((await page.evaluate(() => window.__GRAPHYSX_HOST__.camera.position.toArray())).every((value, i) => Math.abs(value - [21, 22, 23][i]) < 1e-6), "new owner's camera path survives a later resize");
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(kept));
  await page.locator("[data-atmel-studio]").last().click(); await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(kept)); assert.deepEqual(errors, []);
  // The source sun launches the Atmel flight directly, with its own camera and no visit markers.
  await open(page);
  await page.click('[data-atmel-view="overview"]');
  await draw(page);
  await page.locator("[data-atmel-flight]").waitFor();
  await page.click('[data-atmel-phase="0.5"]');
  await draw(page);
  const sun = await frameBounds(page, ["atmel-sun"]);
  await page.mouse.click((sun.minX + sun.maxX) / 2, (sun.minY + sun.maxY) / 2);
  await page.waitForSelector('[data-archive-action="atmel-chase"][aria-pressed="true"]', { state: "attached" });
  await page.waitForFunction(() => window.__GRAPHYSX_HOST__.world.getEntityObject("flight-plane-model")?.children.length > 0);
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.state().world.id), "archive-flightx");
  assert.equal(new URL(page.url()).searchParams.get("atmelPhase"), "0.5");
  assert.equal((await atmosphere()).sky, "lostvalley");
  assert.ok(Math.abs((await atmosphere()).phase - .5) < .1);
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.state().paused), false, "Atmel starts in live flight");
  assert.deepEqual(await page.evaluate(() => window.__GRAPHYSX__.state().selectedIds), [], "The flight starts without an editing gizmo");
  assert.ok(await page.evaluate(() => document.activeElement === window.__GRAPHYSX_HOST__.renderer.domElement));
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.query({ tag: "adapted-inspection-marker" })
    .filter(marker => marker.visible).length), 0, "The source flight hides the Web visit markers");
  await page.evaluate(() => window.__GRAPHYSX__.pause(true));
  await draw(page);
  await capture(page, "atmel-flight");
  const chaseCamera = () => page.evaluate(() => {
    const host = window.__GRAPHYSX_HOST__, plane = host.world.getEntityObject("flight-plane");
    const local = plane.worldToLocal(host.camera.position.clone());
    return { offset: local.toArray(), targetError: host.orbitTarget.distanceTo(plane.getWorldPosition(local)) };
  });
  const initial = await chaseCamera();
  assert.ok(initial.offset.every((v, i) => Math.abs(v - [0, 2.5, 8][i]) < 1e-5) && initial.targetError < 1e-5);
  await page.keyboard.down("w");
  await page.keyboard.down("ArrowLeft");
  await page.keyboard.down("ArrowUp");
  // Sum the curved flight path. The endpoint chord is shorter during a turn.
  const distance = await page.evaluate(() => {
    const plane = window.__GRAPHYSX_HOST__.world.getEntityObject("flight-plane");
    const previous = plane.position.clone();
    let total = 0;
    for (let frame = 0; frame < 60; frame++) {
      window.__GRAPHYSX__.step(1 / 60);
      total += previous.distanceTo(plane.position);
      previous.copy(plane.position);
    }
    return total;
  });
  await draw(page);
  await page.keyboard.up("ArrowUp");
  await page.keyboard.up("ArrowLeft");
  await page.keyboard.up("w");
  const flying = await chaseCamera();
  assert.ok(flying.offset.every((v, i) => Math.abs(v - initial.offset[i]) < 1e-5) && flying.targetError < 1e-5);
  assert.ok(Math.abs(distance - 10) < 1e-5, "One second of Atmel flight covers 10 Studio units");
  assert.ok(await page.evaluate(() => window.__GRAPHYSX__.query({ ids: ["flight-plane"] })[0].position[2] < -9.9));
  assert.ok(await page.evaluate(() => {
    const q = window.__GRAPHYSX_HOST__.world.getEntityObject("flight-plane").quaternion;
    return Math.abs(q.x) > .05 && Math.abs(q.z) > .1;
  }), "Pitch and roll work on launch without clicking the viewport");
  await capture(page, "atmel-flight-turn");
  await page.click(".gx-archive-workbench summary");
  await page.click('[data-archive-action="source-camera"]');
  await draw(page);
  assert.equal(await page.getAttribute('[data-archive-action="atmel-chase"]', "aria-pressed"), "false");
  assert.ok((await chaseCamera()).targetError > 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.click('[data-atmel-view="overview"]');
  await page.click("[data-atmel-flight]");
  await page.waitForSelector('[data-archive-action="atmel-chase"][aria-pressed="true"]', { state: "attached" });
  await page.waitForFunction(() => window.__GRAPHYSX_HOST__.world.getEntityObject("flight-plane-model")?.children.length > 0);
  await draw(page);
  await capture(page, "atmel-flight-mobile");
  const mobile = await chaseCamera();
  assert.ok(mobile.targetError < 1e-5 && mobile.offset[2] > 8 && Math.abs(mobile.offset[1] / mobile.offset[2] - 2.5 / 8) < 1e-5);
  assert.deepEqual(errors, []);
  await writeFile(path.join(artifacts, "cubx-atmel-result.json"), JSON.stringify({ nativeActors: Object.keys(source.actors), sourceChoices: 8, cycles: 8, savedEntities: saved.entities.length, sourcePins: source.sourcePins.length, receipts, flight: { initial, flying, mobile }, errors }, null, 2));
  console.log("CubX Atmel: SYSTEM, notes, eight cycles, layout, glyphs, Studio save/reload, foreign-world fences and FlightX sun launch and chase passed.");
  await context.close();
} finally { await browser.close(); }
