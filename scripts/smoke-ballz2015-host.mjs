import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, namedSave, readStoredScene, sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE || "http://127.0.0.1:4209/";
const address = new URL("?app=ring-field&intro=0", base).href;
const output = path.resolve(process.env.SMOKE_ARTIFACTS || "output/playwright/ballz2015-host");
await mkdir(output, { recursive: true });
const profile = await mkdtemp(path.join(output, "host-profile-"));
const errors = [];
let context, page;

async function openBrowser(viewport = { width: 1280, height: 800 }) {
  context = await launchPersistentSmokeContext(profile, { viewport, reducedMotion: "reduce", acceptDownloads: true });
  page = applySmokeTimeout(context.pages()[0] ?? await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => { if (response.status() >= 400) errors.push(response.status() + " " + response.url()); });
}

async function openPreview() {
  await page.goto(address);
  await page.click("[data-ring-host]");
  await page.locator(".gx-ballz2015-preview:not([hidden])").waitFor();
}

async function capture(name) {
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, name + ".png") });
}

const closeEnough = (actual, expected, tolerance = 1e-5) => assert.ok(
  Math.abs(actual - expected) < tolerance, `${actual} differs from ${expected}`,
);

async function flameCycle() {
  await page.waitForFunction(() => Boolean(window.__GRAPHYSX_HOST__?.world.getEntityObject("ballz2015-flame")
    ?.children.find(object => object.isSprite)?.material.map));
  return page.evaluate(() => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    const fire = world.getEntityObject("ballz2015-flame");
    const sprites = fire.children.filter(object => object.isSprite);
    const [sprite] = sprites;
    const current = () => sprite.material.map.name;
    api.pause(true);
    const now = world.getClock().elapsedSeconds;
    const start = (Math.floor(now / .8) + 1) * .8 + .025;
    api.step(start - now);
    const frames = [current()];
    for (let i = 0; i < 8; i++) {
      api.step(.1);
      frames.push(current());
    }
    return {
      frames, spriteCount: sprites.length, pivot: sprite.center.toArray(),
      bounds: [sprite.boundingBox.min.toArray(), sprite.boundingBox.max.toArray()],
      alphaTest: sprite.material.alphaTest, depthWrite: sprite.material.depthWrite,
      position: fire.position.toArray().map(value => value + 0), scale: fire.scale.toArray(),
    };
  });
}
const expectedCycle = {
  frames: [1, 2, 3, 4, 5, 6, 7, 8, 1].map(index => `/assets/ports/ballz2015-host-v1/flame${index}.jpg`),
  spriteCount: 1, pivot: [.5, 0], bounds: [[-.5, 0, 0], [.5, 1, 0]],
  alphaTest: 128 / 255, depthWrite: true, position: [5, 5, 0], scale: [8, 6, 1],
};
const flight = JSON.parse(await readFile(new URL("./fixtures/prototypes/ballz2015-motion.json", import.meta.url), "utf8"));
const textId = "ballz2015-position-text";
const airplaneId = "ballz2015-stockroom-airplane";
const magicianId = "ballz2015-stockroom-magician";
const gateActorId = "ballz2015-gate-actor";
const cubxActorId = "ballz2015-cubx-actor";
const actorEvidence = JSON.parse(await readFile(new URL("./fixtures/prototypes/ballz2015-gate-actors-tv3d.json", import.meta.url), "utf8"));
const bigWayId = "ballz2015-bigway";
const bigWayPreview = "ballz2015-formation";
const fixturePath = fileURLToPath(new URL("./fixtures/prototypes/bigway-serialization-example.xml", import.meta.url));
const formationTracks = scene => scene.entities
  .filter(entity => entity.tags?.includes(bigWayPreview))
  .toSorted((first, second) => first.id.localeCompare(second.id))
  .map(entity => entity.behaviors?.find(behavior => behavior.id === bigWayId));
const movedPosition = [-23, 3, -16];
const sliderId = "ballz2015-slider-joint";
const sliderPlatform = "ballz2015-lift-floor";
const slideAxis = position => position[1] + 10 + (position[2] + 9) * (2 / 3);

async function beginLiftTrial(button) {
  await page.locator(button).evaluate(element => {
    element.click();
    window.__GRAPHYSX__.pause(true);
  });
}

async function stepLift(seconds, ballId) {
  return page.evaluate(({ seconds, ballId, platformId }) => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    api.step(seconds);
    const platform = world.getEntityObject(platformId);
    const ball = ballId && world.getEntityObject(ballId);
    return { floor: platform.position.toArray(), rotation: platform.quaternion.toArray(), ...(ballId && { ball: ball?.position.toArray() }) };
  }, { seconds, ballId, platformId: sliderPlatform });
}
const formationOccluderMasks = () => page.evaluate(() => {
  const { world } = window.__GRAPHYSX_HOST__;
  return ["ballz2015-lift-floor", "ballz2015-shader"].map(id => world.getEntityObject(id).layers.mask);
});

async function placeCube(index, position, rotationY = 0) {
  await page.selectOption("[data-bigway-flyer]", String(index));
  for (const [axis, value] of ["X", "Y", "Z"].map((axis, index) => [axis, position[index]])) {
    await page.getByRole("spinbutton", { name: "Position " + axis, exact: true }).fill(String(value));
  }
  await page.getByRole("spinbutton", { name: "Rotation Y", exact: true }).fill(String(rotationY));
  await page.getByRole("button", { name: "Placer le cube", exact: true }).click();
  const scene = await sceneDocument(page);
  assert.deepEqual(scene.entities.find(value => value.id === "ballz2015-flyer-" + (index + 1)).transform.position, position);
}

async function proveBigWayMotion(elapsed) {
  const pose = await page.evaluate(({ id, elapsed }) => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    api.pause(true);
    const first = world.getEntityObject("ballz2015-flyer-1");
    const second = world.getEntityObject("ballz2015-flyer-2");
    const track = api.exportDocument().entities.find(entity => entity.id === "ballz2015-flyer-1")
      .behaviors.find(behavior => behavior.id === id);
    if (!track) throw new Error("Missing BigWay track. " + document.querySelector("[data-bigway-status]")?.textContent);
    const seconds = track.startSeconds + elapsed - world.getClock().elapsedSeconds;
    if (!(seconds > 0)) throw new Error("The BigWay clip has already passed the sample");
    api.step(seconds);
    return { position: first.position.toArray(), turn: first.quaternion.y, secondY: second.position.y };
  }, { id: bigWayId, elapsed });
  [-24, 1.5, -18].forEach((expected, index) => closeEnough(pose.position[index], expected, .08));
  closeEnough(pose.turn, Math.sin(Math.PI / 12), .02);
  closeEnough(pose.secondY, 0, .05);
}

async function measureGateActor(restart = false) {
  const expected = actorEvidence.actors[0].samples.filter(sample => [0, .5, 4, 8, 10.5, 14].includes(sample.elapsed));
  const measured = await page.evaluate(({id, restart, expected}) => {
    const {api, world} = window.__GRAPHYSX_HOST__;
    if (restart) document.querySelector("[data-host-gate-replay]").click();
    api.pause(true);
    const track = api.exportDocument().entities.find(entity=>entity.id===id).behaviors[0];
    const samples = [];
    for (const source of expected) {
      const delta = track.startSeconds + source.elapsed - world.getClock().elapsedSeconds;
      if (delta < -1e-6) continue;
      if (delta > 1e-6) {
        const result = api.step(delta);
        if (!result.ok) throw Error(result.error);
      }
      const actual = world.getEntityObject(id).position.toArray();
      const native = [source.matrix[12],source.matrix[13],-source.matrix[14]];
      samples.push({elapsed:source.elapsed,actual,error:Math.hypot(...actual.map((value,axis)=>value-native[axis]))});
    }
    return {track,samples};
  }, {id:gateActorId,restart,expected});
  assert.equal(measured.track.durationSeconds,249/24);
  assert.equal(measured.track.positions.length,250);
  assert.equal(measured.track.loop,false);
  assert.ok(measured.samples.length>=2);
  assert.ok(Math.max(...measured.samples.map(sample=>sample.error))<.002);
  assert.deepEqual(measured.samples.at(-1).actual,measured.samples.at(-2).actual,"One-shot gate keeps its final pose");
  return measured;
}

try {
  await openBrowser();
  await openPreview();
  const original = await sceneDocument(page);
  const normalLayers = await formationOccluderMasks();
  assert.ok(normalLayers.every(mask => mask !== 0));
  const entity = id => original.entities.find(value => value.id === id);
  const lift = entity("ballz2015-lift-floor");
  const foot = entity("ballz2015-lift-foot");
  assert.deepEqual(lift.transform.position, [0, -10, -9]);
  assert.deepEqual([lift.geometry.width, lift.geometry.height, lift.geometry.depth], [10, .5, 10]);
  assert.equal(lift.physics.mode, "dynamic");
  assert.equal(lift.physics.mass, .5);
  assert.equal(lift.physics.gravityScale, 0);
  assert.deepEqual(lift.behaviors, []);
  const sliderJoint = original.joints.find(value => value.id === sliderId);
  assert.equal(sliderJoint.type, "prismatic");
  assert.equal(sliderJoint.bodyA, lift.id);
  assert.equal(sliderJoint.bodyB, foot.id);
  assert.deepEqual(sliderJoint.anchorB, [0, 2, 0]);
  assert.equal(lift.material.texture.id, "checker");
  assert.deepEqual(foot.transform.position, [0, -12, -9]);
  assert.deepEqual([foot.geometry.width, foot.geometry.height, foot.geometry.depth], [3, 1, 3]);
  const flyers = original.entities.filter(value => value.tags?.includes("ballz2015-formation"));
  assert.equal(flyers.length, 8);
  for (let index = 0; index < flyers.length; index++) {
    const flyer = entity(`ballz2015-flyer-${index + 1}`);
    assert.deepEqual(flyer.transform.position, [-25 + 5 * index, 0, -20]);
    assert.deepEqual([flyer.geometry.width, flyer.geometry.height, flyer.geometry.depth], [1.5, 1.5, 1.5]);
    assert.equal(flyer.material.texture.id, "zack");
    assert.equal(flyer.material.color, index === 0 ? "#00ff00" : "#ffffff");
    assert.equal(flyer.physics.mode, "static");
  }
  assert.deepEqual(entity("ballz2015-flame").transform.position, [5, 5, 0]);
  const boxes = original.entities.filter(value => value.tags?.includes("ballz2015-boxes"));
  assert.equal(boxes.length, 32);
  assert.ok(boxes.every(box => box.physics.mode === "dynamic"));
  assert.deepEqual(entity("ballz2015-column-0").transform.position, [3, .02, -2]);
  assert.deepEqual(entity("ballz2015-pile-5-0").transform.position.slice(0, 1), [-.25]);
  assert.deepEqual(entity("ballz2015-test-kinematic").transform.position, [2, 2, -2]);
  assert.equal(entity("ballz2015-test-kinematic").physics.mass, 2);
  const shadedCube = entity("ballz2015-shader");
  assert.equal(shadedCube.material.shader.id, "archive-ppl");
  assert.deepEqual(shadedCube.material.shader.lightPosition, [0, 0, 10]);
  assert.equal(shadedCube.material.shader.bumpAmount, .01);
  assert.equal(shadedCube.material.texture.id, "ballz2015-cube-diffuse");
  assert.equal(shadedCube.material.normalTexture.id, "ballz2015-cube-normal");
  assert.deepEqual(entity("ballz2015-zack").transform.position, [-20, 3, 30]);
  assert.deepEqual(entity(magicianId).transform.position, [40, 3, -40]);
  assert.equal(entity(magicianId).material.texture.id, "zack");
  const carrier = entity(entity(airplaneId).parentId);
  assert.deepEqual(carrier.transform.position, [-5, 2, -15]);
  assert.equal(entity(airplaneId).asset.id, "archive-suzanne2-airplane");
  assert.deepEqual(entity(entity(airplaneId).parentId).behaviors[0], {
    id: "ballz2015-stockroom-spline-follow", type: "follow-spline",
    splineId: "ballz2015-stockroom-flight", speed: 4, loop: true, orientToPath: true, lookAheadNodes: .1,
  });
  assert.equal(entity(textId).label, "POS: 0, 10, 0");
  assert.deepEqual(entity(textId).transform.position, [0, 10, 0]);
  assert.deepEqual(entity(cubxActorId).transform.position,[20,5,-10]);
  assert.deepEqual(entity(cubxActorId).transform.scale,[.1,.1,.1]);
  assert.equal(original.entities.filter(value=>value.id.startsWith(cubxActorId+"-mesh-")).length,44);
  assert.equal(entity(gateActorId).physics,undefined);
  await page.selectOption("[data-host-view]", textId);
  await capture("ballz2015-native-position-text");
  const drawnText = await page.evaluate(id => {
    const object = window.__GRAPHYSX_HOST__.world.getEntityObject(id);
    const mesh = object.getObjectByProperty("isMesh", true);
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    return { vertices: mesh.geometry.getAttribute("position").count, triangles: mesh.geometry.index.count / 3, color: material.color.getHexString() };
  }, textId);
  assert.deepEqual(drawnText, { vertices: 5426, triangles: 4540, color: "0000ff" });
  await page.selectOption("[data-host-view]", magicianId);
  await capture("ballz2015-stockroom-zack");
  const sample = flight.positionSamples[1];
  const animated = await page.evaluate(({ id, seconds }) => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    api.step(seconds);
    return world.getEntityObject(id).position.toArray();
  }, { id: carrier.id, seconds: sample.seconds });
  const native = [sample.position[0], sample.position[1], -sample.position[2]];
  assert.ok(Math.hypot(...animated.map((value, axis) => value - native[axis])) < .35, "The StockRoom plane follows the measured TV3D flight");
  await page.selectOption("[data-host-view]", airplaneId);
  await capture("ballz2015-stockroom-flight");

  await page.selectOption("[data-host-view]", gateActorId);
  await capture("ballz2015-gate1-source");
  const gateNative = await measureGateActor(true);
  await capture("ballz2015-gate1-finished");
  await page.selectOption("[data-host-view]", cubxActorId);
  await capture("ballz2015-cubx-actor");

  await openPreview();
  await page.selectOption("[data-host-view]", "ballz2015-boxes");
  await capture("ballz2015-source-piles");
  await page.selectOption("[data-host-view]", "ballz2015-shader");
  await capture("ballz2015-source-cube-shader");
  await page.selectOption("[data-host-view]", "ballz2015-lift");
  const fire = entity("ballz2015-flame");
  assert.equal(fire.billboardCycle, "tv3d-ballz2015-fire");
  assert.equal(original.entities.filter(value => value.tags?.includes("ballz2015-fire")).length, 1);
  const idle = await stepLift(2);
  idle.floor.forEach((value, index) => closeEnough(value, lift.transform.position[index], .02));
  await beginLiftTrial("[data-host-ride]");
  const loaded = await stepLift(2, "ballz2015-lift-test-ball");
  closeEnough(loaded.floor[1], -11.25, .06);
  closeEnough(slideAxis(loaded.floor), 0, .05);
  closeEnough(Math.hypot(...loaded.rotation.slice(0, 3)), 0, .04);
  closeEnough(loaded.ball[1] - loaded.floor[1], .35, .06);
  await capture("ballz2015-slider");

  await beginLiftTrial("[data-host-gate]");
  const overrun = await stepLift(.5, "ballz2015-lift-test-driver");
  assert.ok(overrun.floor[2] < -40.12 && overrun.floor[2] > -40.61, "the platform coasts after the gate cutoff");
  closeEnough(slideAxis(overrun.floor), 0, .05);
  assert.ok(overrun.ball[1] > overrun.floor[1] + .23);
  await capture("ballz2015-slider-gate");
  const weighted = await stepLift(2);
  assert.ok(weighted.floor[2] > -39, "the rider can push the released platform back down the incline");
  await page.selectOption("[data-host-view]", "ballz2015-formation");
  assert.deepEqual(await formationOccluderMasks(), [0, 0]);
  await capture("ballz2015-formation");
  assert.deepEqual(await flameCycle(), expectedCycle);
  await page.selectOption("[data-host-view]", "ballz2015-fire");
  assert.deepEqual(await formationOccluderMasks(), normalLayers);
  await capture("ballz2015-fire");
  await page.evaluate(() => window.__GRAPHYSX_HOST__.frameView([19, 8, 0], [5, 8, 0], 0));
  await capture("ballz2015-fire-side");

  await page.selectOption("[data-host-view]", bigWayPreview);
  await page.locator(".gx-bigway summary").click();
  const bigWayStatus = page.locator("[data-bigway-status]");
  await bigWayStatus.getByText(/^2 poses/).waitFor();
  assert.ok(await page.locator("[data-bigway-play]").isDisabled());
  assert.ok(await page.locator("[data-bigway-export]").isDisabled());
  await placeCube(0, movedPosition, 60);
  await page.click("[data-bigway-capture]");
  await bigWayStatus.getByText(/^3 poses/).waitFor();
  await placeCube(1, [-20, 2, -20]);
  await page.click("[data-bigway-capture]");
  await bigWayStatus.getByText(/^4 poses/).waitFor();
  await page.locator("[data-bigway-play]").evaluate(button => {
    button.click();
    window.__GRAPHYSX__.pause(true);
  });
  await proveBigWayMotion(1.5);
  await capture("bigway-pose-preview");
  const downloadReady = page.waitForEvent("download");
  await page.click("[data-bigway-export]");
  const download = await downloadReady;
  assert.equal(download.suggestedFilename(), "Formation-BigWay.xml");
  const exportedXml = path.join(output, "bigway-export.xml");
  await download.saveAs(exportedXml);
  const xml = await readFile(exportedXml, "utf8");
  assert.match(xml, /<m_Vector3 x="-23" y="3" z="16" \/>/);
  const exportedTurns = xml.match(/<Orientations>[\s\S]*?<\/Orientations>/g);
  assert.equal(exportedTurns?.length, 8);
  const firstFlyerYaw = [...exportedTurns[0].matchAll(/y="([^"]+)"/g)].map(match => Number(match[1]));
  assert.equal(firstFlyerYaw.length, 4);
  closeEnough(firstFlyerYaw[3], -60);

  const beforeInvalid = canonicalScene(await sceneDocument(page));
  const upload = page.locator("[data-bigway-file]");
  await upload.setInputFiles({ name: "MyWorld.xml", mimeType: "application/xml", buffer: Buffer.from("<CScene3D />") });
  await bigWayStatus.getByText("Format XML BigWay attendu.").waitFor();
  assert.deepEqual(canonicalScene(await sceneDocument(page)), beforeInvalid);
  await upload.setInputFiles(fixturePath);
  await bigWayStatus.getByText(/^3 poses/).waitFor();
  assert.deepEqual((await sceneDocument(page)).entities.find(value => value.id === "ballz2015-flyer-1").transform.position, [-25, 0, -20]);
  await page.locator("[data-bigway-play]").evaluate(button => {
    button.click();
    window.__GRAPHYSX__.pause(true);
  });
  const nativePaths = formationTracks(await sceneDocument(page));
  assert.equal(nativePaths.length, 8);
  assert.deepEqual(nativePaths[0].positions.at(-1), [2, -23, 3, -15]);
  assert.deepEqual(nativePaths[0].rotations.at(-1).slice(1).map(value => value || 0), [0, 0, 0, 1]);
  await upload.setInputFiles(exportedXml);
  await bigWayStatus.getByText(/^4 poses/).waitFor();

  await page.click("[data-host-studio]");
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  const edited = await page.evaluate(id => window.__GRAPHYSX__.update(id, { transform: { position: [.25, 10, 0] } }), textId);
  assert.equal(edited.ok, true);
  const authored = await sceneDocument(page);
  assert.equal(authored.id, original.id);
  assert.deepEqual(await formationOccluderMasks(), normalLayers);
  assert.deepEqual(authored.entities.find(entity => entity.id === textId).transform.position, [.25, 10, 0]);
  assert.deepEqual(authored.entities.find(value => value.id === lift.id).behaviors, lift.behaviors);
  assert.deepEqual(authored.entities.find(value=>value.id===gateActorId).behaviors,entity(gateActorId).behaviors);
  assert.deepEqual(authored.joints.find(value => value.id === sliderId), sliderJoint);
  assert.ok(authored.entities.find(value => value.id === "ballz2015-lift-test-driver"));
  assert.equal(authored.entities.filter(value => value.tags?.includes("ballz2015-formation")).length, 8);
  const authoredTracks = formationTracks(authored);
  assert.ok(authored.entities.filter(entity => entity.tags?.includes(bigWayPreview)).every(entity => entity.physics.mode === "kinematic"));
  assert.ok(authoredTracks.every(track => track?.startSeconds === 0 && track.loop === false && track.positions.length === 4));
  assert.deepEqual(authoredTracks[0].positions.at(-1), [3, ...movedPosition]);
  assert.deepEqual(authoredTracks[1].positions.at(-1), [3, -20, 2, -20]);
  closeEnough(authoredTracks[0].rotations.at(-1)[2], .5);
  await namedSave(page, "Mécanismes BallZ2015 QA");
  const studioUrl = page.url();
  assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page, "Mécanismes BallZ2015 QA"))), canonicalScene(authored));
  await context.close();
  context = null;
  await openBrowser({ width: 390, height: 844 });
  await page.goto(studioUrl);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(id => window.__GRAPHYSX__?.exportDocument()?.id === id, authored.id);
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(authored));
  await page.waitForFunction(ids => ids.every(id => window.__GRAPHYSX__.query({ ids: [id] })[0]?.asset?.status === "ready"), [textId, airplaneId]);
  const reopenedLift = await stepLift(.5);
  assert.ok(reopenedLift.floor[2] < -40.12, "the saved joint and gate trial still move in a new browser");
  await proveBigWayMotion(1.5);
  assert.deepEqual(await flameCycle(), expectedCycle);
  const gateAfterReopen = await measureGateActor();
  await openPreview();
  await page.selectOption("[data-host-view]", bigWayPreview);
  await page.locator(".gx-bigway summary").click();
  await page.getByRole("button", { name: "Placer le cube", exact: true }).waitFor();
  await capture("bigway-formation-390");
  await page.locator("[data-bigway-file]").setInputFiles(fixturePath);
  await page.getByText(/^3 poses/).waitFor();
  await page.selectOption("[data-host-view]", "ballz2015-fire");
  assert.deepEqual(await flameCycle(), expectedCycle);
  await capture("ballz2015-fire-390");
  await page.click("[data-host-play]");
  await page.getByText("Ramasse deux anneaux · clic maintenu ou flèches", { exact: true }).waitFor();
  assert.deepEqual(formationTracks(await sceneDocument(page)), nativePaths.map(track => ({ ...track, startSeconds: 0 })));
  await page.click("[data-course-back]");
  await page.locator("[data-ring-host]").waitFor();
  assert.deepEqual(errors, []);
  await writeFile(path.join(output, "ballz2015-host.json"), JSON.stringify({
    passed: true, flyerCount: flyers.length, sourceDynamicBoxes: boxes.length, frameSequence: [1, 2, 3, 4, 5, 6, 7, 8, 1],
    slider: { idle: true, lowerFoot: loaded.floor, gateOverrun: overrun.floor, weightAfterRelease: weighted.floor, savedGateReplayed: true },
    studioAfterRestart: true,
    stockroomFlight: true, stockroomMagician: true, nativePositionText: drawnText, editedPositionTextReopened: true,
    gateActor: {nativeSamples:gateNative.samples,coldSamples:gateAfterReopen.samples,loop:false,cubxMeshes:44},
    bigWay: { synchronizedCubes: authoredTracks.length, poses: 4, rotations: true, legacyFixtureImported: true, xmlReimported: true, playedAfterReopen: true, courseHandoff: true },
  }) + "\n");
  console.log("PASS BallZ2015 dynamic slider contacts and gate cutoff, BigWay XML and cold Studio replay, StockRoom and flame cycle");
} finally {
  await context?.close();
}
