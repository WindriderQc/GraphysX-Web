import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { applySmokeTimeout, launchPersistentSmokeContext } from "./smoke-harness.mjs";
import { canonicalScene, drawStudio, enterCompleteStudio, namedSave, readStoredScene, sceneDocument } from "./studio-smoke-helpers.mjs";

const base = process.env.SMOKE_BASE ?? "http://127.0.0.1:4274/";
const output = path.resolve(process.env.SMOKE_ARTIFACTS ?? "output/playwright/suzanne-contacts");
await fs.mkdir(output, { recursive: true });
const profile = await fs.mkdtemp(path.join(output, "contacts-profile-"));
const errors = [], receipts = [];
let context, page;

async function openBrowser() {
  context = await launchPersistentSmokeContext(profile, { viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" });
  page = applySmokeTimeout(await context.newPage());
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  page.on("response", response => { if (response.status() >= 400) errors.push(response.status() + " " + response.url()); });
}

async function freeze() {
  await page.locator(".gx-bz-source-hud").waitFor();
  await page.evaluate(() => {
    window.__GRAPHYSX__.pause(true);
    window.__GRAPHYSX_HOST__.setRenderOnDemand(true);
  });
  await drawStudio(page);
}

async function shot(name) {
  await drawStudio(page);
  await page.screenshot({ path: path.join(output, name + ".png") });
}

async function probeSuzanneContacts(name) {
  const proof = await page.evaluate(() => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    const { subjectId, presentation } = api.rules.get();
    const prefix = presentation.sourceId.replace('scene3d-', '');
    const read = id => api.query({ ids: [id] })[0];
    const floor = read(prefix + '-floor'), wall = read(prefix + '-wall-24-0');
    if (!floor || !wall) throw Error('Missing original board colliders');
    const radius = read(subjectId).geometry.radius, scale = radius / .3;
    const floorTop = floor.position[1] + floor.geometry.height / 2;
    const nearWall = wall.position[2] + wall.geometry.depth / 2;
    const place = position => {
      api.pause(true);
      const reset = api.rules.reset();
      if (!reset.ok) throw Error(reset.error);
      // Clear roaming humans from the measurement lane. The two actual
      // board colliders and the saved player physics stay live.
      const actors = api.query({ tag: 'scene3d-human' }).map((entity, index) => ({
        id: entity.id, position: [180 + index, 30, 180], quaternion: [0, 0, 0, 1],
      }));
      world.applyHostPoses(actors);
      if (world.applyHostPoses([{ id: subjectId, position, quaternion: [0, 0, 0, 1] }]) !== 1) {
        throw Error('The source ball must be live');
      }
    };
    const bounce = axis => {
      let incoming = 0;
      for (let tick = 0; tick < 100; tick++) {
        const before = read(subjectId).physics.linearVelocity[axis];
        const step = api.step(1 / 60);
        if (!step.ok) throw Error(step.error);
        const after = read(subjectId).physics.linearVelocity[axis];
        incoming = Math.min(incoming, before);
        if (after > .01 && incoming < -.1) return { incoming: -incoming, outgoing: after, ratio: -after / incoming };
      }
      throw Error('The source ball did not rebound on axis ' + axis);
    };
    place([wall.position[0], floorTop + radius + scale, nearWall + 4 * scale]);
    const ground = bounce(1);
    place([wall.position[0], wall.position[1] + .12, nearWall + radius + .8 * scale]);
    const kick = api.steer(subjectId, { headingDegrees: 0, kick: 1 });
    if (!kick.ok) throw Error(kick.error);
    const barrier = bounce(2);
    return { ground, barrier, wallMode: read(wall.id).physics.mode, wallBefore: wall.position, wallAfter: read(wall.id).position };
  });
  assert.ok(proof.ground.ratio > .22 && proof.ground.ratio < .36, 'Scene3D floor rebound ' + JSON.stringify(proof.ground));
  assert.ok(proof.barrier.ratio > .35 && proof.barrier.ratio < .45, 'Scene3D wall rebound ' + JSON.stringify(proof.barrier));
  assert.equal(proof.wallMode, 'static');
  assert.deepEqual(proof.wallAfter, proof.wallBefore);
  await shot(name);
  receipts.push({ sourceContacts: name, ...proof });
}

async function probeAirframeContact(name) {
  const proof = await page.evaluate(() => {
    const { api, world } = window.__GRAPHYSX_HOST__;
    const { subjectId } = api.rules.get();
    const aircraft = "native-suzanne-airplane-body";
    const flight = "native-suzanne-airplane";
    const read = id => api.query({ ids: [id] })[0];
    const origin = [0, 32, 0];
    const scale = 2.4;
    const beforeFlight = world.getEntityObject(flight).getWorldPosition(world.group.position.clone());
    // Raise the two live bodies above the floor and cone for a repeatable contact.
    const result = api.transaction([
      { op: "update", id: aircraft, patch: { transform: { position: origin, rotationDegrees: [0, 0, 0] },
        physics: { linearVelocity: [0, 0, 0], angularVelocity: [0, 0, 0] } } },
      { op: "update", id: subjectId, patch: { transform: { position: origin.map((v, i) => v + [.7, -.1, -4.5][i] * scale) },
        physics: { linearVelocity: [-.35 * scale, 0, 4 * scale], angularVelocity: [0, 0, 0] } } },
    ]);
    if (!result.ok) throw Error(result.error);
    for (let tick = 1; tick <= 60; tick++) {
      const step = api.step(1 / 60);
      if (!step.ok) throw Error(step.error);
      const body = read(aircraft), ball = read(subjectId);
      if (body.physics.linearVelocity[2] > .3) {
        return { tick, mass: body.physics.mass, hull: body.physics.collider, ballForward: ball.physics.linearVelocity[2] / scale,
          hullForward: body.physics.linearVelocity[2] / scale, hullSpin: Math.hypot(...body.physics.angularVelocity),
          flightDistance: world.getEntityObject(flight).getWorldPosition(world.group.position.clone()).distanceTo(beforeFlight) };
      }
    }
    throw Error("The ball did not move the live airplane hull");
  });
  assert.equal(proof.mass, 2);
  assert.equal(proof.hull.effective, "convex-hull");
  assert.equal(proof.hull.vertexCount, 11);
  assert.equal(proof.tick, 22);
  assert.ok(Math.abs(proof.ballForward - .716) < .03 && Math.abs(proof.hullForward - 1.596) < .03
    && Math.abs(proof.hullSpin - 1.36) < .03, JSON.stringify(proof));
  assert.ok(proof.flightDistance > 2, "The TV3D flight must keep moving independently of the hull");
  receipts.push({ airframeContact: name, ...proof });
}

async function probeExtremes(name) {
  const proof = await page.evaluate(() => {
    const { api } = window.__GRAPHYSX_HOST__;
    const { subjectId } = api.rules.get();
    const aircraft = "native-suzanne-airplane-body";
    const read = id => api.query({ ids:[id] })[0].physics;
    const place = (id, offset, velocity, spin=0) => ({
      op:"update",id,patch:{
        transform:{position:offset.map((n,i)=>n*2.4+(i===1?32:0)),rotationDegrees:[0,0,0]},
        physics:{linearVelocity:velocity.map(n=>n*2.4),angularVelocity:[0,spin,0]},
      },
    });
    const check = result => { if (!result.ok) throw Error(result.error); };
    const wing = x => {
      check(api.transaction([place(aircraft,[0,0,0],[0,0,0]),place(subjectId,[x,.3,-2],[0,0,12])]));
      for (let tick=1;tick<=20;tick++) {
        check(api.step(1/60));
        const spin=Math.hypot(...read(aircraft).angularVelocity);
        if (spin>.01) return {tick,spin};
      }
      return null;
    };
    const gap=wing(3.21), tip=wing(-2.84), inside=wing(3.14);
    check(api.transaction([place(aircraft,[0,0,0],[0,0,0],101),place(subjectId,[0,0,-10],[0,0,0],65)]));
    check(api.step(1/60));
    return {gap,tip,inside,ballSpin:read(subjectId).angularVelocity[1],planeSpin:read(aircraft).angularVelocity[1]};
  });
  assert.equal(proof.gap,null,JSON.stringify(proof));
  assert.equal(proof.tip?.tick,11,JSON.stringify(proof));
  assert.equal(proof.inside?.tick,11,JSON.stringify(proof));
  assert.ok(Math.abs(proof.ballSpin-41.557)<.01 && Math.abs(proof.planeSpin-41.326)<.01,JSON.stringify(proof));
  // Isolate the two actual saved colliders after the wing trials.
  const landing = await page.evaluate(() => {
    const api = window.__GRAPHYSX__, scene = api.exportDocument();
    const plane = scene.entities.find(e=>e.id==="native-suzanne-airplane-body");
    const floor = scene.entities.find(e=>e.id===scene.rules.presentation.sourceId.replace("scene3d-","")+"-floor");
    if (![plane,floor].every(e=>e.tags.includes("scene3d-airframe-landing"))) throw Error("Landing tags lost");
    plane.transform.position = [-36,12,-36];
    plane.transform.rotationDegrees = [0,0,0];
    plane.physics.linearVelocity = [0,0,0];
    plane.physics.angularVelocity = [0,0,0];
    const setup = {schema:scene.schema,id:"landing",label:"Landing",entities:[plane,floor],
      environment:{ground:{visible:false},physics:scene.environment.physics}};
    const loaded = api.load(setup);
    if (!loaded.ok) throw Error(loaded.error);
    api.pause(true);
    let firstSpin;
    for (let tick=1;tick<=300;tick++) {
      if (!api.step(1/60).ok) throw Error("Landing step");
      if (tick===55) firstSpin=Math.hypot(...api.query({ids:[plane.id]})[0].physics.angularVelocity);
    }
    const end=api.query({ids:[plane.id]})[0].position.map((v,i)=>v/2.4+(i===1?0:20));
    return {firstSpin,end};
  });
  const reference=JSON.parse(await fs.readFile(new URL("./fixtures/suzanne-landing.json",import.meta.url)));
  const final=reference.samples.at(-1);
  assert.ok(Math.hypot(...landing.end.map((v,i)=>v-final[i+2]))<.6,JSON.stringify(landing));
  assert.ok(landing.firstSpin>0 && landing.firstSpin<10.5,JSON.stringify(landing));
  receipts.push({extremes:name,...proof,landing});
}

try {
  await openBrowser();
  for (const name of ["suzanne1", "suzanne2"]) {
    await page.goto(new URL("?app=native-games&profile=scene3d-" + name + "&intro=0", base).href);
    await page.locator("[data-ng-play]:enabled").waitFor();
    await page.click("[data-ng-play]");
    await freeze();
    await probeSuzanneContacts(name + "-contacts");
    await probeAirframeContact(name);
    await probeExtremes(name);
  }
  // Start the saved scene from the regular source entry. The previous
  // run has a deliberately staged impact and parked humans.
  await page.goto(new URL("?app=native-games&profile=scene3d-suzanne2&intro=0", base).href);
  await page.locator("[data-ng-play]:enabled").waitFor();
  await page.locator("[data-ng-studio]").click();
  await enterCompleteStudio(page);
  const inspector=page.locator("[data-gx-game-rules]");
  await inspector.getByLabel("Champ de vision du jeu",{exact:true}).fill("53");
  await inspector.getByRole("button",{name:"Appliquer règles et caméra",exact:true}).click();
  await page.locator(".gx-ed-toolbar").getByRole("button",{name:"Mode simple",exact:true}).click();
  const before = await sceneDocument(page);
  assert.equal(before.rules.presentation.camera.fov,53);
  const player = before.entities.find(entity => entity.id === before.rules.subjectId);
  assert.ok(player.physics.principalInertia.every(value => Math.abs(value - .06048) < 1e-9));
  const aircraft = before.entities.find(entity => entity.id === "native-suzanne-airplane-body");
  assert.deepEqual(aircraft.transform.position, [-36, 12, -36]);
  assert.equal(aircraft.physics.collider, "convex-hull");
  await namedSave(page, "Contacts Suzanne");
  const savedUrl = page.url(), stored = JSON.parse(await readStoredScene(page, "Contacts Suzanne"));
  assert.deepEqual(canonicalScene(stored), canonicalScene(before));
  await context.close();

  await openBrowser();
  await page.goto(savedUrl);
  await page.locator(".gx-studio-simple:not([hidden])").waitFor();
  await page.waitForFunction(() => window.__GRAPHYSX__?.exportDocument().id === "native-gameplay-scene3d-suzanne2");
  await page.evaluate(() => {
    window.__GRAPHYSX__.pause(true);
    window.__GRAPHYSX_HOST__.setRenderOnDemand(true);
  });
  assert.deepEqual(canonicalScene(await sceneDocument(page)), canonicalScene(stored));
  await page.click("[data-studio-action=test]");
  await freeze();
  assert.equal(await page.evaluate(()=>window.__GRAPHYSX_HOST__.camera.fov),53);
  await probeSuzanneContacts("studio-cold-contacts");
  await probeAirframeContact("studio-cold");
  await probeExtremes("studio-cold");
  assert.deepEqual(errors, []);
  await fs.writeFile(path.join(output, "suzanne-contacts.json"), JSON.stringify({ passed: true, base, receipts }, null, 2));
  console.log("PASS both Suzanne airframe contacts, floor/wall rebounds and exact cold Studio replay");
} catch (error) {
  if (page && !page.isClosed()) await page.screenshot({ path: path.join(output, "suzanne-contacts-failure.png") }).catch(() => {});
  await fs.writeFile(path.join(output, "suzanne-contacts-failure.json"), JSON.stringify({ error: error.message, errors, receipts }, null, 2));
  throw error;
} finally {
  await context?.close();
}
