import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchSmokeBrowser, useLightRender } from "./smoke-harness.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4188/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS || "output/playwright/quest3-diagnostics");
await mkdir(output, { recursive: true });
const browser = await launchSmokeBrowser();
const reports = {};

try {
  for (const [profile, hz, scale, foveation] of [["economy", 72, .7, .7], ["balanced", 90, .85, .5]]) {
    const page = applySmokeTimeout(await browser.newPage({ viewport: { width: 1100, height: 750 }, acceptDownloads: true }));
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await useLightRender(page, { resolution: .5 });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "xr", { configurable: true, value: {
        isSessionSupported: async () => true,
        requestSession: async () => {
          const session = new EventTarget();
          session.visibilityState = "visible";
          session.supportedFrameRates = new Float32Array([72, 90, 120]);
          session.frameRate = 72;
          session.updateTargetFrameRate = async rate => { session.frameRate = rate; };
          session.requestReferenceSpace = async () => new EventTarget();
          session.end = async () => session.dispatchEvent(new Event("end"));
          return session;
        },
      } });
    });
    let releaseReads = 0;
    await page.route("**/release.json", route => {
      releaseReads++;
      return route.fulfill({ json: { sha: "f".repeat(40) } });
    });
    await page.goto(new URL("?app=quest3", base).href);
    await page.waitForFunction(() => window.__GRAPHYSX_QUEST3__?.visualReady);
    const revision = await page.locator('meta[name="graphysx-revision"]').getAttribute("content") || null;
    if (process.env.SMOKE_EXPECTED_REVISION) assert.equal(revision, process.env.SMOKE_EXPECTED_REVISION);
    await page.getByRole("button", { name: "Diagnostic", exact: true }).click();
    const exportButton = page.getByRole("button", { name: "Exporter le diagnostic VR", exact: true });
    assert.equal(await exportButton.isDisabled(), true);
    await page.getByRole("combobox", { name: "Qualité VR" }).selectOption(profile);
    await page.evaluate(() => {
      const { host } = window.__GRAPHYSX_QUEST3__;
      const xr = host.renderer.xr;
      xr.setSession = async () => {};
      xr.getReferenceSpace = () => new EventTarget();
      window.nacreTestProfile = [];
      for (const method of ["setFramebufferScaleFactor", "setFoveation"]) {
        const original = xr[method].bind(xr);
        xr[method] = value => { window.nacreTestProfile.push(value); original(value); };
      }
    });
    await page.getByRole("button", { name: "Entrer en VR", exact: true }).click();
    await page.waitForFunction(() => window.__GRAPHYSX_QUEST3__.vr.session.snapshot.phase === "active");
    assert.deepEqual(await page.evaluate(() => window.nacreTestProfile), [scale, foveation]);
    const phase = expected => page.waitForFunction(value => window.__GRAPHYSX_QUEST3__.mission.phase === value, expected);
    await phase("cell");

    await page.evaluate(() => {
      const { host, vr } = window.__GRAPHYSX_QUEST3__;
      const { ray, grip } = vr.input.slots[0];
      ray.dispatchEvent({ type: "connected", data: { handedness: "right", targetRayMode: "tracked-pointer",
        profiles: ["meta-quest-touch-plus"], targetRaySpace: {}, gripSpace: {},
        gamepad: { mapping: "xr-standard", buttons: [], axes: [] } } });
      ray.visible = grip.visible = true;
      const pose = xyz => {
        grip.position.fromArray(xyz);
        vr.rig.worldToLocal(grip.position);
        grip.updateMatrix();
        host.scene.updateMatrixWorld(true);
      };
      const select = (name, controllerX = 0) => {
        const target = host.scene.getObjectByName(name) || host.world.getEntityObject(name);
        if (window.__GRAPHYSX_QUEST3__.holding) ray.position.copy(grip.position);
        else ray.position.set(controllerX, 1.4, -.1);
        ray.updateMatrix();
        ray.updateMatrixWorld(true);
        const origin = ray.getWorldPosition(ray.position.clone());
        const direction = target.getWorldPosition(origin.clone()).sub(origin).normalize();
        ray.quaternion.setFromUnitVectors(direction.clone().set(0, 0, -1), direction);
        ray.updateMatrix();
        ray.updateMatrixWorld(true);
        ray.dispatchEvent({ type: "selectstart" });
        ray.dispatchEvent({ type: "selectend" });
      };
      const waitFrames = count => new Promise(resolve => {
        const unsubscribe = host.subscribeFrame(() => { if (--count <= 0) { unsubscribe(); resolve(); } });
      });
      let frame = 0;
      host.subscribeFrame(() => {
        const motion = Math.sin(++frame / 7);
        vr.camera.position.set(.22 * motion, 1.46 + .14 * motion, -.12 * motion);
        vr.camera.rotation.y = .4 * motion;
      });
      window.nacreTest = { pose, select, waitFrames };
      pose([.65, 1.12, .15]);
      ray.dispatchEvent({ type: "squeezestart" });
    });
    await phase("carrying");
    const cellTravel = await page.evaluate(async () => {
      const { host } = window.__GRAPHYSX_QUEST3__;
      const cell = host.world.getEntityObject("nacre-cell");
      const { pose, waitFrames } = window.nacreTest;
      const start = cell.position.clone();
      for (const position of [[.84, 1.22, -.1], [1.12, 1.38, -.58]]) { pose(position); await waitFrames(5); }
      const travel = cell.position.distanceTo(start);
      pose([.65, 1.12, .15]);
      await waitFrames(3);
      return travel;
    });
    assert.ok(cellTravel > .7, "the cell follows the moving grip before the transfer");
    await page.evaluate(async () => {
      const { vr } = window.__GRAPHYSX_QUEST3__;
      const { pose, select, waitFrames } = window.nacreTest;
      select("nacre-ui:RÉACTEUR");
      if (JSON.parse(window.render_game_to_text()).view !== 1) throw Error("The controller did not reach the reactor view");
      for (const position of [[.65, 1.35, -7.7], [1, 1.18, -8.15]]) { pose(position); await waitFrames(5); }
      vr.input.slots[0].ray.dispatchEvent({ type: "squeezeend" });
    });
    await phase("docked");
    assert.equal(await page.evaluate(() => {
      window.nacreTest.select("nacre-control");
      return window.__GRAPHYSX_QUEST3__.mission.phase;
    }), "charging", "the controller reaches the reactor switch");
    await phase("charging");
    await phase("opening");
    await phase("ready");
    await page.evaluate(() => window.nacreTest.select("nacre-ui:BELVÉDÈRE", .25));
    await phase("complete");
    await page.evaluate(() => window.nacreTest.waitFrames(18));
    assert.ok(await page.evaluate(() => window.__GRAPHYSX_QUEST3__.host.audio.tracked.get("nacre-reactor-sound").node.isPlaying));
    await page.screenshot({ path: path.join(output, `nacre-quest-${profile}-belvedere.png`) });
    await page.evaluate(() => window.__GRAPHYSX_QUEST3__.vr.session.exit());

    const [download] = await Promise.all([page.waitForEvent("download"), exportButton.click()]);
    assert.match(download.suggestedFilename(), new RegExp(`^nacre-quest-${profile}-.+\\.json$`));
    const file = path.join(output, `nacre-quest-${profile}.json`);
    await download.saveAs(file);
    const report = JSON.parse(await readFile(file, "utf8"));
    assert.equal(report.revision, revision);
    assert.equal(releaseReads, 0, "an old tab must identify the loaded build, not the currently published release");
    assert.equal(report.profile, profile);
    assert.equal(report.requestedHz, hz);
    assert.deepEqual(report.zones.map(zone => zone.zone), ["cell", "reactor", "belvedere"]);
    for (const zone of report.zones) {
      assert.deepEqual(zone.activeHz, [hz]);
      assert.ok(zone.frameIntervalMs.samples >= 3 && zone.frameIntervalMs.max > 0, JSON.stringify(zone));
      assert.ok(zone.cpuSubmissionMs.samples > zone.frameIntervalMs.samples);
    }
    assert.deepEqual(errors, []);
    await page.screenshot({ path: path.join(output, `nacre-quest-${profile}.png`) });
    reports[profile] = { report, cellTravel };
    console.log(`PASS ${profile} ${hz} Hz synthetic XR, ${report.zones.map(zone => `${zone.zone}=${zone.frameIntervalMs.samples}`).join(", ")} moving intervals`);
    await page.close();
  }
  await writeFile(path.join(output, "nacre-quest-diagnostics-comparison.json"), JSON.stringify(reports, null, 2));
} finally {
  await browser.close();
}
