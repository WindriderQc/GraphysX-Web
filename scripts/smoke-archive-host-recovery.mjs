import assert from "node:assert/strict";
import { readFile, writeFile, mkdir, mkdtemp } from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, namedSave, readStoredScene, sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS || "output/playwright/host-recovery");
const motion = JSON.parse(await readFile(new URL("./fixtures/suzanne-cubx-motion.json", import.meta.url)));
const expected = motion.samples.filter(sample => sample.seconds === 1);
await mkdir(output, { recursive: true });
const profileRoot = await mkdtemp(path.join(output, "host-profile-"));
const errors = [], receipts = [];
let context, page;

async function openBrowser() {
  context = await launchPersistentSmokeContext(profileRoot, { viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  page = applySmokeTimeout(context.pages()[0] ?? await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("response", response => { if (response.status() >= 400) errors.push(response.status() + " " + response.url()); });
}
async function capture(name) {
  await page.evaluate(() => window.__GRAPHYSX_HOST__.requestRender());
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, name + ".png") });
}
async function setupSuzanne(number) {
  await page.goto(new URL("?app=native-games&profile=scene3d-suzanne" + number + "&intro=0", base).href);
  await page.locator("[data-ng-play]:enabled").waitFor();
}
async function checkCubx() {
  const proof = await page.evaluate(samples => {
    const host = window.__GRAPHYSX_HOST__, api = window.__GRAPHYSX__;
    const actors = api.query({ tag: "scene3d-cubx-actor" }).toSorted((a, b) => a.id.localeCompare(b.id));
    const measurements = [];
    for (const actor of actors) {
      const root = host.world.getEntityObject(actor.id);
      root.updateWorldMatrix(true, true);
      const inverse = root.matrixWorld.clone().invert();
      let parts = 0;
      root.traverse(object => { if (object.isMesh) parts++; });
      let error = 0;
      for (const { node, matrix } of samples) {
        const object = host.world.getEntityObject(actor.id + "-node-" + node);
        const actual = inverse.clone().multiply(object.matrixWorld).elements;
        error = Math.max(error, ...actual.map((value, i) => Math.abs(value - matrix[i])));
      }
      measurements.push({ id: actor.id, position: actor.position, parts, error });
    }
    return { time: api.state().elapsedSeconds, measurements };
  }, expected);
  assert.ok(Math.abs(proof.time - 1) < 1e-6);
  assert.equal(proof.measurements.length, 2);
  for (const actor of proof.measurements) {
    assert.equal(actor.parts, 44);
    assert.ok(actor.error < .012, JSON.stringify(actor));
  }
  return proof.measurements;
}
async function saveAndReopen(name, sceneId) {
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await namedSave(page, name);
  const raw = await readStoredScene(page, name), saved = await sceneDocument(page);
  assert.deepEqual(canonicalScene(JSON.parse(raw)), canonicalScene(saved));
  const address = page.url();
  await context.close();
  await openBrowser();
  await page.goto(address);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(id => window.__GRAPHYSX__?.exportDocument().id === id, sceneId);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(saved));
  assert.equal(await readStoredScene(page, name), raw);
}

async function waitForRoom2Materials() {
  await page.waitForFunction(() => {
    const room = window.__GRAPHYSX_HOST__?.world.getEntityObject("room2-shell");
    const material = room?.material[0];
    const shader = material?.userData.graphysxArchiveMeshlightShader;
    return !!(material?.map?.image?.width && material.normalMap?.image?.width
      && material.userData.graphysxAgentSpecularTexture && shader?.fragmentShader.includes("gxMeshlightParallax"));
  });
}

async function checkRoom2Shadows() {
  const proof = await page.evaluate(async () => {
    const { api, renderer, world } = window.__GRAPHYSX_HOST__;
    const host = window.__GRAPHYSX_HOST__;
    const room = world.getEntityObject("room2-shell");
    const light = world.getEntityObject("room2-light").children.find(child => child.isPointLight);
    const shader = room.material[0].userData.graphysxArchiveMeshlightShader;
    const render = () => new Promise((resolve, reject) => {
      const cleanup = host.subscribeAfterRender(() => {
        cleanup();
        const shadow = light?.shadow;
        if (!shadow?.map) {
          reject(Error("Room2 point light has no rendered depth atlas"));
          return;
        }
        const { width, height } = renderer.domElement;
        const pixels = new Uint8Array(width * height * 4);
        const gl = renderer.getContext();
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        const viewport = shadow.getViewport(5); // Cube face looking down on the teapot.
        const texel = new Uint8Array(4);
        renderer.readRenderTargetPixels(shadow.map, (viewport.x + .5) * shadow.mapSize.x,
          (viewport.y + .5) * shadow.mapSize.y, 1, 1, texel);
        const [r, g, b, a] = texel;
        const depth = r / 256 + g / 65536 + b / 16777216 + a / 4278190080;
        resolve({ pixels, distance: shadow.camera.near + depth * (shadow.camera.far - shadow.camera.near) });
      });
      host.requestRender();
    });
    host.setRenderOnDemand(true);
    let restored = false;
    try {
      const withTeapot = await render();
      const disabled = api.update("room2-teapot", { castShadow: false });
      if (!disabled.ok) throw Error(disabled.error);
      const withoutTeapot = await render();
      const enabled = api.update("room2-teapot", { castShadow: true });
      if (!enabled.ok) throw Error(enabled.error);
      restored = true;
      await render();
      let darkenedPixels = 0;
      for (let pixel = 0; pixel < withTeapot.pixels.length; pixel += 4) {
        if (withoutTeapot.pixels[pixel] - withTeapot.pixels[pixel] >= 12) darkenedPixels++;
      }
      return {
        castShadow: light.castShadow, size: light.shadow.mapSize.toArray(), near: light.shadow.camera.near, far: light.shadow.camera.far,
        depthMaterial: room.customDistanceMaterial?.isMeshDistanceMaterial === true,
        sampledKernel: shader.fragmentShader.includes("i < 8") && shader.fragmentShader.includes("0.0001 * c"),
        vertexDepth: shader.vertexShader.includes("gxRoom2ReceiverDepth"),
        withTeapot: withTeapot.distance, withoutTeapot: withoutTeapot.distance, darkenedPixels,
      };
    } finally {
      if (!restored) api.update("room2-teapot", { castShadow: true });
      host.setRenderOnDemand(false);
    }
  });
  assert.equal(proof.castShadow, true);
  assert.deepEqual(proof.size, [1024, 1024]);
  assert.deepEqual([proof.near, proof.far], [1, 1500]);
  assert.ok(proof.depthMaterial && proof.sampledKernel && proof.vertexDepth, JSON.stringify(proof));
  assert.ok(proof.withTeapot > 8 && proof.withTeapot < 19, JSON.stringify(proof));
  assert.ok(proof.withoutTeapot - proof.withTeapot > 4 && proof.darkenedPixels > 20, JSON.stringify(proof));
  return proof;
}

const room2Pose = () => page.evaluate(() => {
  const host = window.__GRAPHYSX_HOST__;
  return { position: host.camera.position.toArray(), target: host.orbitTarget.toArray() };
});

async function checkRoom2Orbit() {
  // Direct TV3D MoveAroundPoint capture with the demo's 0.01° starting yaw and two 15° steps.
  const left = page.getByRole("button", { name: "Orbite Room2 à gauche" });
  await left.click();
  await left.click();
  const measured = await room2Pose();
  const native = [25.0075531, 20, -43.2969];
  assert.ok(Math.max(...measured.position.map((value, i) => Math.abs(value - native[i]))) < .0001, JSON.stringify(measured));
  assert.deepEqual(measured.target, [0, 0, 0]);
  await page.getByRole("button", { name: "Vue de départ" }).click();
  assert.deepEqual((await room2Pose()).position.map(Math.round), [0, 20, 20]);
  return measured;
}

try {
  await openBrowser();
  for (const number of [1, 2]) {
    await setupSuzanne(number);
    await page.click("[data-ng-cubx]");
    await page.getByText("CubX 1 sur 2.", { exact: false }).waitFor();
    await capture("suzanne" + number + "-cubx-first");
    await page.click("[data-ng-cubx]");
    await page.getByText("CubX 2 sur 2.", { exact: false }).waitFor();
    await capture("suzanne" + number + "-cubx-second");
    await page.locator("[data-ng-play]").evaluate(button => {
      button.click();
      window.__GRAPHYSX__.pause(true);
      const result = window.__GRAPHYSX__.step(1);
      if (!result.ok) throw Error(result.error);
    });
    const measurements = await checkCubx();
    assert.deepEqual(measurements.map(item => item.position), number === 1
      ? [[-46.8,13.2,-46.8],[46.8,13.2,46.8]]
      : [[-46.8,13.2,46.8],[46.8,13.2,46.8]]);
    receipts.push({ suzanne: number, measurements });
    console.log("PASS Suzanne " + number + " source CubX positions, view controls and sampled animation");
  }
  await setupSuzanne(2);
  await page.click("[data-ng-studio]");
  await saveAndReopen("Suzanne CubX", "native-gameplay-scene3d-suzanne2");
  await page.evaluate(() => {
    window.__GRAPHYSX__.pause(true);
    const result = window.__GRAPHYSX__.step(1);
    if (!result.ok) throw Error(result.error);
  });
  const reopened = await checkCubx();
  receipts.push({ savedCubx: true, reopened });
  console.log("PASS authored CubX tracks and exact scene bytes after cold Studio reopen");

  await page.goto(new URL("?intro=0", base).href);
  await page.locator(".gx-welcome--center").waitFor();
  await page.click(".gx-go-archive");
  await page.click('[data-scene-id="archive-shadow-room2"]');
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const room2Controls = page.getByRole("group", { name: "Caméra Room2" });
  await room2Controls.waitFor();
  await page.click('[data-studio-action="undo"]');
  await room2Controls.waitFor({ state: "detached" });
  await page.click('[data-studio-action="redo"]');
  await room2Controls.waitFor();
  await waitForRoom2Materials();
  const shadowScene = await sceneDocument(page);
  assert.equal(shadowScene.id, "archive-shadow-room2");
  const room = shadowScene.entities.find(entity => entity.id === "room2-shell");
  const teapot = shadowScene.entities.find(entity => entity.id === "room2-teapot");
  const light = shadowScene.entities.find(entity => entity.id === "room2-light");
  assert.deepEqual(room.transform.position, [0,-12.5,0]);
  assert.deepEqual(room.transform.scale, [2,2,2]);
  assert.equal(room.mesh.indices.length, 56 * 3);
  assert.deepEqual(teapot.transform.scale, [3,3,3]);
  assert.equal(teapot.mesh.positions.length, 1178 * 3);
  assert.equal(teapot.mesh.indices.length, 2256 * 3);
  assert.deepEqual(light.transform.position, [0,15,0]);
  assert.equal(light.castShadow, true);
  assert.equal(room.material.shader.shadowKernel, "tv3d-room2");
  const shadowProof = await checkRoom2Shadows();
  await capture("shadow-room2");
  const room2Orbit = await checkRoom2Orbit();
  const orbitKey = async (key, sign) => {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(direction => window.__GRAPHYSX_HOST__.camera.position.x * direction > 5, sign);
    } finally {
      await page.keyboard.up(key);
    }
  };
  await orbitKey("a", 1);
  await capture("shadow-room2-orbit");
  await page.getByRole("button", { name: "Vue de départ" }).click();
  await orbitKey("d", -1);
  const beforeInput = await room2Pose();
  const objectSearch = page.getByRole("searchbox", { name: "Trouver un objet", exact: true });
  await objectSearch.press("a");
  assert.equal(await objectSearch.inputValue(), "a");
  const afterInput = await room2Pose();
  assert.ok(Math.max(...afterInput.position.map((value, i) => Math.abs(value - beforeInput.position[i]))) < .0001);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(shadowScene), "Camera moves must never modify the scene");
  await objectSearch.fill("");
  await saveAndReopen("Salle Room2", "archive-shadow-room2");
  await waitForRoom2Materials();
  await checkRoom2Shadows();
  await capture("shadow-room2-cold");
  const teapotWidth = await page.evaluate(() => {
    const host = window.__GRAPHYSX_HOST__;
    const mesh = host.world.getEntityObject("room2-teapot"), points = mesh.geometry.attributes.position;
    const point = mesh.position.clone();
    let left = 1, right = -1;
    for (let i = 0; i < points.count; i++) {
      mesh.localToWorld(point.fromBufferAttribute(points, i)).project(host.camera);
      left = Math.min(left, point.x);
      right = Math.max(right, point.x);
    }
    return (right - left) * innerWidth / 2;
  });
  assert.ok(teapotWidth > 144, "The reopened Room2 camera must keep the teapot readable: " + teapotWidth);
  await checkRoom2Orbit();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Orbite Room2 à droite" }).click();
  assert.ok((await room2Pose()).position[0] < -12);
  await capture("shadow-room2-mobile-orbit");
  await page.goto(new URL("?intro=0", base).href);
  await page.locator(".gx-welcome--center").waitFor();
  assert.equal(await page.locator(".gx-room2-camera").count(), 0);
  receipts.push({ room2: true, roomTriangles: 56, teapotTriangles: 2256, savedRoom2: true, teapotWidth, room2Orbit, shadowProof });
  assert.deepEqual(errors, []);
  await writeFile(path.join(output, "host-recovery.json"), JSON.stringify({ passed: true, base, receipts }, null, 2));
  console.log("PASS Room2 real cubic shadows, materials, A/D orbit, touch controls and cold Studio reopen");
} catch (error) {
  if (page && !page.isClosed()) await capture("host-recovery-failure").catch(() => {});
  throw error;
} finally {
  await context?.close();
}
