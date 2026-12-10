import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { launchPersistentSmokeContext, launchSmokeBrowser, applySmokeTimeout } from "./smoke-harness.mjs";
import { namedSave, sceneDocument, canonicalScene, drawStudio } from "./studio-smoke-helpers.mjs";
const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4210/", output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/zombiekiller");
await fs.mkdir(output, { recursive: true });
const profile = await fs.mkdtemp(path.join(output, "hunt-profile-")), errors = [], receipts = [];
let context, browser, page;
const state = () => page.evaluate(() => JSON.parse(window.render_game_to_text()).application);
const attach = async ctx => {
  const p = applySmokeTimeout(await ctx.newPage());
  p.on("pageerror", e => errors.push(e.message)); p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  p.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + r.url()); });
  p.on("requestfailed", r => { if (r.failure()?.errorText !== "net::ERR_ABORTED") errors.push(r.failure()?.errorText + " " + r.url()); }); return p;
};
const screenshot = async name => {
  await page.evaluate(() => window.__GRAPHYSX_HOST__.setFramesSuspended(false)); await drawStudio(page);
  await page.screenshot({ path: path.join(output, name + ".png") });
  await page.evaluate(() => window.__GRAPHYSX_HOST__.setFramesSuspended(true));
};
const reachable = async selectors => {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  for (const s of selectors) {
    const locator = page.locator(s); await locator.scrollIntoViewIfNeeded();
    assert.ok(await locator.evaluate(e => { const r = e.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), s + " is reachable at 44px");
  }
};
const step = ms => page.evaluate(ms => window.advanceTime(ms), ms);
// Sample the actual shared render loop: advanceTime explicitly reframes the camera and
// would hide a follow camera that only updates at the HUD's 100 ms polling interval.
const cameraJourney = async following => {
  await page.keyboard.down("ArrowUp");
  try {
    await page.evaluate(() => {
      const host = window.__GRAPHYSX_HOST__, api = window.__GRAPHYSX__;
      window.__zombieCameraTrace = [];
      const stop = host.subscribeAfterRender(delta => {
        const player = api.query({ ids: ["zombiekiller-player"] })[0].position;
        window.__zombieCameraTrace.push({ delta, player, camera: host.camera.position.toArray(), target: host.orbitTarget.toArray() });
        if (window.__zombieCameraTrace.length === 32) stop();
      });
    });
    await page.waitForFunction(() => window.__zombieCameraTrace?.length === 32);
  } finally { await page.keyboard.up("ArrowUp"); }
  const samples = await page.evaluate(() => window.__zombieCameraTrace);
  await fs.writeFile(path.join(output, following ? "camera-follow.json" : "camera-overview.json"), JSON.stringify(samples));
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const moving = samples.slice(1).filter((s, i) => distance(s.player, samples[i].player) > .001);
  assert.ok(moving.length >= 6, "camera proof observes actual physical movement across rendered frames");
  assert.ok(distance(samples[0].player, samples.at(-1).player) > .25, "held input physically moves the player during camera reception");
  if (following) {
    const lag = Math.max(...samples.map(s => Math.hypot(s.target[0] - s.player[0], s.target[2] - (s.player[2] - 3))));
    assert.ok(lag < .003, `follow camera must track every rendered frame, maximum planar lag ${lag.toFixed(4)} m`);
  } else {
    assert.ok(samples.every(s => distance(s.target, samples[0].target) < .003 && distance(s.camera, samples[0].camera) < .003), "overview stays fixed while the actual player moves");
  }
  return { frames: samples.length, movingFrames: moving.length };
};
const park = async () => page.evaluate(() => {
  const api = window.__GRAPHYSX__, actors = api.rules.get().hunt.actors;
  const result = api.transaction(actors.map((a, i) => ({ op: "update", id: a.id, patch: { transform: { position: [-11 + (i % 6) * 4, .5, -11 + Math.floor(i / 6) * 3] }, steering: { force: 0 }, tags: ["zombiekiller", "hunt-actor", "hunt-" + a.role], visible: true } })));
  if (!result.ok) throw Error(result.error);
  api.update("zombiekiller-player", { transform: { position: [0, 1.05, 10], rotationDegrees: [0, 0, 0] }, steering: { thrust: 0, headingDegrees: 0 } });
});
try {
  context = await launchPersistentSmokeContext(profile, { viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" }); page = await attach(context);
  await page.goto(new URL("?intro=0", base).href); await page.click(".gx-go-games"); await page.click('[data-collection="all"]'); await page.click('[data-course-id="archive-zombiekiller"]');
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text?.() ?? "{}").application?.ready);
  assert.equal(new URL(page.url()).searchParams.get("app"), "zombiekiller");
  assert.equal((await state()).run.hunt.humans, 14); assert.equal((await state()).run.hunt.zombies, 10);
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.query({ type: "model" }).filter(m => m.asset?.status === "ready").length), 2);
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.remove("zk-human-0").ok), false, "required actors cannot be deleted into an unloadable document");
  await reachable(["[data-zk-home]", "[data-zk-studio]", "[data-zk-start]"]); await screenshot("zombiekiller-menu");
  await page.click("[data-zk-start]");
  await page.setViewportSize({ width: 640, height: 480 });
  await page.evaluate(() => window.__GRAPHYSX_HOST__.setFramesSuspended(false));
  const follow = await cameraJourney(true);
  await page.screenshot({ path: path.join(output, "zombiekiller-camera-follow.png") });
  await page.click("[data-zk-restart]"); await page.click("[data-zk-camera]");
  const overview = await cameraJourney(false);
  await page.click("[data-zk-camera]");
  assert.ok(await page.evaluate(() => { const h = window.__GRAPHYSX_HOST__, p = window.__GRAPHYSX__.query({ ids: ["zombiekiller-player"] })[0].position; return Math.hypot(h.orbitTarget.x - p[0], h.orbitTarget.z - p[2] + 3) < .003; }), "returning to follow immediately frames the current player");
  receipts.push({ cameraFollow: follow, cameraOverview: overview });
  console.log("PASS per-render physical camera follow, fixed overview and immediate follow return");
  await page.click("[data-zk-restart]"); await page.setViewportSize({ width: 1440, height: 960 });
  await page.evaluate(() => window.__GRAPHYSX_HOST__.setFramesSuspended(true));
  const before = (await state()).player.position;
  await page.keyboard.down("ArrowUp"); await step(700); await page.keyboard.up("ArrowUp");
  assert.ok(Math.hypot(...(await state()).player.position.map((v, i) => v - before[i])) > .3, "held controls roll the actual body");
  assert.equal((await state()).player.steering.thrust, 0);
  await park(); await step(500); await page.keyboard.press("Space"); const jump = (await state()).player.physics.linearVelocity[1]; assert.ok(jump > 3);
  await page.keyboard.press("Space"); assert.ok((await state()).player.physics.linearVelocity[1] <= jump + .001, "ground contact is required for a second jump");
  await page.click("[data-zk-pause]"); const paused = await page.evaluate(() => window.__GRAPHYSX__.state().elapsedSeconds); await step(1000); await page.keyboard.press("KeyB");
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.state().elapsedSeconds), paused); assert.equal(await page.evaluate(() => window.__GRAPHYSX__.query({ tag: "hunt-projectile" }).length), 0);
  await page.click("[data-zk-pause]"); await park();
  await page.evaluate(() => window.__GRAPHYSX__.update("zk-zombie-0", { transform: { position: [0, .5, 5] } }));
  await page.keyboard.press("KeyB"); assert.equal(await page.evaluate(() => window.__GRAPHYSX__.query({ tag: "hunt-projectile" }).length), 1);
  await step(250);
  assert.ok((await state()).actors.find(a => a.id === "zk-zombie-0").tags.includes("hunt-defeated"), "real B-key shot defeats the target");
  assert.ok(await page.evaluate(() => window.__GRAPHYSX__.events().events.some(e => e.type === "hunt.defeated" && e.data.cause === "shot")));
  await step(1200); assert.equal(await page.evaluate(() => window.__GRAPHYSX__.query({ tag: "hunt-projectile" }).length), 0);
  await screenshot("zombiekiller-hunt"); receipts.push({ movement: true, groundedJump: true, pause: true, shot: true, expiry: true });
  console.log("PASS movement, grounded jump, pause, real shot and expiry");

  // All other actors are physically parked away from these isolated, actual solver contacts.
  await page.click("[data-zk-restart]"); await park();
  await page.evaluate(() => {
    const api = window.__GRAPHYSX__; api.update("zombiekiller-player", { transform: { position: [10, 1.05, 10] } });
    api.update("zk-zombie-0", { transform: { position: [0, .5, 5] } }); api.update("zk-human-0", { transform: { position: [.8, .5, 5] } }); api.rules.set(api.rules.get());
  });
  await step(2900); assert.ok(!(await state()).actors.find(a => a.id === "zk-human-0").tags.includes("hunt-zombie"));
  await step(250); assert.ok((await state()).actors.find(a => a.id === "zk-human-0").tags.includes("hunt-zombie"));
  assert.equal(await page.evaluate(() => window.__GRAPHYSX__.query({ ids: ["zk-human-0-zombie-ring"] })[0].visible), true);
  await page.evaluate(() => window.__GRAPHYSX__.update("zombiekiller-player", { transform: { position: [0, 5, 5] } })); await step(20);
  assert.ok(!(await state()).actors.find(a => a.id === "zk-zombie-0").tags.includes("hunt-defeated"), "flying over a target cannot squash it");
  await page.evaluate(() => window.__GRAPHYSX__.update("zombiekiller-player", { transform: { position: [0, 1.05, 6.1] } })); await step(20);
  assert.ok((await state()).actors.find(a => a.id === "zk-zombie-0").tags.includes("hunt-defeated"));
  await page.evaluate(() => window.__GRAPHYSX__.update("zk-zombie-0", { transform: { position: [2, .5, 5] }, material: { color: "#c99b68" } }));
  assert.equal(await page.evaluate(() => window.__GRAPHYSX_HOST__.world.hostBody("zk-zombie-0") === null), true, "editing a defeated actor does not resurrect a collider");
  receipts.push({ infectionGrace: true, infectionVisuals: true, heightContact: true, squash: true, defeatedEdit: true });
  console.log("PASS physical infection, height contact and defeated collider edits");

  await page.click("[data-zk-studio]"); await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.equal(await page.locator(".gx-zk").count(), 0); assert.equal(await page.evaluate(() => window.__GRAPHYSX__.state().paused), true);
  await page.evaluate(() => {
    const api = window.__GRAPHYSX__; api.update("zk-crypt-a", { transform: { position: [-4, .9, -6] }, material: { color: "#97664d" } }); api.update("zk-human-1", { steering: { force: 2.7 } });
    const rules = api.rules.get(); rules.hunt.infectionGraceSeconds = 600; api.rules.set(rules);
  });
  const expected = await sceneDocument(page); await namedSave(page, "ZombieKiller QA variant"); const savedUrl = page.url();
  await screenshot("zombiekiller-studio"); await context.close(); context = null;
  context = await launchPersistentSmokeContext(profile, { viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" }); page = await attach(context); await page.goto(savedUrl);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor(); await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).studio?.savedName === "ZombieKiller QA variant");
  const reopened = await sceneDocument(page);
  await fs.writeFile(path.join(output, "saved-document.json"), JSON.stringify(expected)); await fs.writeFile(path.join(output, "reopened-document.json"), JSON.stringify(reopened));
  assert.deepEqual(canonicalScene(reopened), canonicalScene(expected), "real browser process restart retains edited geometry, roles, defeated state, steering and rules");
  assert.equal(await page.evaluate(() => window.__GRAPHYSX_HOST__.world.hostBody("zk-zombie-0") === null), true);
  await screenshot("zombiekiller-cold-studio"); await page.click('[data-studio-action="test"]');
  await page.locator("[data-gx-hunt-fire]").waitFor(); assert.equal(await page.evaluate(() => window.__GRAPHYSX_HOST__.mode), "play");
  const nativeStep = await page.evaluate(() => {
    const a = window.__GRAPHYSX__; window.__GRAPHYSX_HOST__.setFramesSuspended(true); a.pause(true);
    const before = a.query({ ids: ["zk-human-1"] })[0].position; a.step(.5); const after = a.query({ ids: ["zk-human-1"] })[0].position;
    const authored = a.spawn({ id: "keep-tagged-prop", type: "box", tags: ["hunt-projectile"] }); if (!authored.ok) throw Error(authored.error);
    a.rules.reset(); return { moved: Math.hypot(...after.map((v, i) => v - before[i])), protectedProp: a.query({ ids: ["keep-tagged-prop"] }).length, force: a.query({ ids: ["zk-human-1"] })[0].steering.force, counts: a.rules.status().hunt };
  });
  assert.ok(nativeStep.moved > .02, "edited AI runs inside api.step without the revival application"); assert.equal(nativeStep.protectedProp, 1, "authored tagged props are not temporary projectiles"); assert.equal(nativeStep.force, 2.7); assert.equal(nativeStep.counts.humans, 14); assert.equal(nativeStep.counts.zombies, 10);
  await page.click("[data-gx-hunt-studio]"); await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  assert.equal(await page.evaluate(() => window.__GRAPHYSX_HOST__.mode), "editor"); assert.equal(await page.evaluate(() => window.__GRAPHYSX__.rules.get().hunt.infectionGraceSeconds), 600);
  receipts.push({ modifiedSave: true, diskProcessRestart: true, exactDocument: true, studioTestAndReturn: true });
  console.log("PASS exact modified document after real disk process restart and Studio test return");

  // Fresh native arena for physical wall interception, complete/reset, and responsive UI.
  await context.close(); context = null; browser = await launchSmokeBrowser(); context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" }); page = await attach(context);
  await page.goto(new URL("?app=zombiekiller&intro=0", base).href); await page.waitForFunction(() => JSON.parse(window.render_game_to_text?.() ?? "{}").application?.ready);
  await page.click("[data-zk-start]"); await page.evaluate(() => window.__GRAPHYSX_HOST__.setFramesSuspended(true)); await park();
  await page.evaluate(() => {
    const a = window.__GRAPHYSX__; a.update("zombiekiller-player", { transform: { position: [6.5, 1.05, 9] }, steering: { headingDegrees: 0 } }); a.update("zk-zombie-0", { transform: { position: [6.5, .5, 2] } });
  });
  await page.keyboard.press("KeyB"); await step(600);
  assert.ok(!(await state()).actors.find(a => a.id === "zk-zombie-0").tags.includes("hunt-defeated"), "crypt blocks a real physical shot");
  await page.click("[data-zk-restart]"); await park();
  // Reach every target with the same player body, keeping a human out of the way.
  for (const actor of (await state()).actors.filter(a => a.tags.includes("hunt-zombie"))) {
    await page.evaluate(id => { const a = window.__GRAPHYSX__, p = a.query({ ids: [id] })[0].position; a.update("zombiekiller-player", { transform: { position: [p[0], p[1] + .54, p[2] + 1.1] } }); }, actor.id); await step(20);
  }
  assert.equal((await state()).run.phase, "complete"); assert.equal((await state()).run.hunt.zombies, 0); await screenshot("zombiekiller-complete");
  await page.click("[data-zk-restart]"); assert.equal((await state()).run.hunt.zombies, 10); assert.equal((await state()).run.hunt.humans, 14);
  assert.equal(await page.evaluate(() => window.__GRAPHYSX_HOST__.world.hostBody("zk-zombie-0") !== null), true);
  receipts.push({ physicalOcclusion: true, actualCompletion: true, resetBodiesAndRoles: true });
  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 720 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport); await page.goto(new URL("?app=zombiekiller&intro=0", base).href); await page.waitForFunction(() => JSON.parse(window.render_game_to_text?.() ?? "{}").application?.ready);
    await screenshot(`zombiekiller-menu-${viewport.width}`); await reachable(["[data-zk-home]", "[data-zk-studio]", "[data-zk-start]"]);
    await page.click("[data-zk-start]"); await page.evaluate(() => { window.__GRAPHYSX_HOST__.setFramesSuspended(true); window.__GRAPHYSX__.pause(true); });
    await screenshot(`zombiekiller-${viewport.width}`); await reachable(["[data-zk-home]", "[data-zk-studio]", "[data-zk-pause]", "[data-zk-restart]", "[data-zk-camera]"]);
    await page.click("[data-zk-pause]"); await reachable(["[data-zk-fire]", '[data-zk-dir="up"]', "[data-zk-jump]"]);
    const pad = await page.locator('[data-zk-dir="up"]').boundingBox(); await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height / 2); await page.mouse.down(); await step(300); await page.mouse.up();
    assert.equal((await state()).player.steering.thrust, 0); receipts.push({ viewport, reachable: true, touchRelease: true });
  }
  assert.deepEqual(errors, []); await fs.writeFile(path.join(output, "zombiekiller.json"), JSON.stringify({ passed: true, errors, receipts }, null, 2));
  console.log("PASS ZombieKiller: source assets, physical play/shot/occlusion/infection/finish/reset, real disk restart, edited Studio/test return and 320/390/844 controls");
} catch (error) {
  if (page && !page.isClosed()) { await page.screenshot({ path: path.join(output, "failure.png") }).catch(() => {}); await fs.writeFile(path.join(output, "failure-state.json"), JSON.stringify(await state().catch(() => null), null, 2)); }
  await fs.writeFile(path.join(output, "failure-errors.json"), JSON.stringify(errors, null, 2)); throw error;
} finally { await context?.close(); await browser?.close(); }
