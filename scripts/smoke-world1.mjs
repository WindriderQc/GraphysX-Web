import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { applySmokeTimeout, launchSmokeBrowser } from "./smoke-harness.mjs";

// The two source openings are offset. Qualify the real route using only
// gravity and the ball's four public push interactions, including the ride.
const BASE = process.env.SMOKE_BASE || "http://127.0.0.1:4188/";
const ART = process.env.SMOKE_ARTIFACTS || path.resolve("output/smoke");
mkdirSync(ART, { recursive: true });
const browser = await launchSmokeBrowser();
const page = applySmokeTimeout(await browser.newPage({ viewport: {width: 1280, height: 800} }));
const out = {}, errors = [];
page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
page.on("pageerror", error => errors.push(error.message));

try {
  await page.goto(new URL("?intro=0", BASE).href);
  await page.click(".gx-go-games");
  await page.click('.gx-shelf [data-collection="archive"]');
  await page.click('[data-course-id="archive-world1"]');
  await page.waitForFunction(() => {
    const api = window.__GRAPHYSX__, models = api?.query({tag: "archive-mesh"}) ?? [];
    return api?.state()?.world.id === "archive-world1" && models.length === 5 &&
      models.every(model => model.asset?.status === "ready" &&
        model.physics?.collider?.effective === (model.id === "world1-elevator" ? "convex-hull" : "trimesh"));
  });
  out.run = await page.evaluate(() => {
    const {api, world} = window.__GRAPHYSX_HOST__;
    api.pause(true);
    api.rules.reset();
    const models = api.query({tag: "archive-mesh"});
    const materialNames = new Set();
    let triangles = 0;
    for (const model of models) {
      world.getEntityObject(model.id).traverse(mesh => {
        if (!mesh.isMesh) return;
        triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          if (material.map) materialNames.add(material.name);
        }
      });
    }
    const ball = () => api.query({ids: ["world1-ball"]})[0];
    const position = id => api.query({ids:[id]})[0].position;
    const state = () => ({t: api.state().elapsedSeconds, p: ball().position, v: ball().physics.linearVelocity,
      gate: api.rules.status().checkpointIndex, phase: api.rules.status().phase, lift: position("world1-elevator")});
    const trace = [state()];
    const tick = (n = 1) => { for (let i = 0; i < n; i++) api.step(1/60); };
    const until = (condition, frames) => {
      for (let i = 0; i < frames && !condition(); i++) tick();
      trace.push(state());
      return condition();
    };
    const push = direction => {
      const result = api.interact("world1-ball", "push-" + direction);
      if (!result.ok) throw Error(result.error);
    };
    // The same four interactions are exposed to the player via the game HUD.
    // Regulate their cadence towards a waypoint without moving the ball directly.
    const steer = (target, limit = 4.5) => {
      const b = ball(), v = b.physics.linearVelocity;
      for (const [axis, plus, minus] of [[0,"east","west"],[2,"south","north"]]) {
        const desired = Math.max(-limit, Math.min(limit, (target[axis] - b.position[axis]) * 1.6));
        const error = desired - v[axis];
        if (Math.abs(error) > .9) push(error > 0 ? plus : minus);
      }
    };
    const drive = (target, condition, frames, limit) => {
      for (let i=0; i<frames && !condition(); i+=5) { steer(target, limit); tick(5); }
      trace.push(state()); return condition();
    };
    const initial = api.rules.status(), entityCount = api.state().entities.length;
    const first = position("world1-hole-gate-1"), second = position("world1-hole-gate-2");
    const elevatorStart = position("world1-elevator");
    const firstLanded = until(() => api.rules.status().checkpointIndex === 1 && ball().position[1] < -4 && Math.abs(ball().physics.linearVelocity[1]) < .3, 180);
    const lowerReached = drive(second, () => api.rules.status().checkpointIndex === 2, 360);
    const onLift = drive(second, () => {
      const b = ball(), lift = position("world1-elevator");
      return Math.abs(b.position[1] - lift[1] - .635) < .2 && Math.abs(b.physics.linearVelocity[1]) < .5;
    }, 160, 2);
    // Settle above the lower landing; the rider stays on the moving source platform.
    const settled = drive(second, () => Math.abs(ball().physics.linearVelocity[0]) < .5 && Math.abs(ball().physics.linearVelocity[2]) < .5, 60, 1);
    // Balance the ball on the moving platform using the same controls as on
    // the plates. A sphere can roll off a flat translating surface.
    const arrived = () => Math.abs(position("world1-elevator")[2] - elevatorStart[2]) > 18.9;
    for (let i=0; i<1300 && !arrived(); i+=5) {
      const lift = position("world1-elevator");
      steer([second[0],0,lift[2]-.75],3.5);
      tick(5);
      if (i%120===0) trace.push(state());
    }
    const docked = arrived();
    const dock = state();
    const carriedDistance = Math.abs(dock.p[2] - second[2]);
    const onDeck = drive([second[0], 0, dock.lift[2] - 9], () => ball().position[2] < dock.lift[2] - 7 && ball().position[1] > -10, 310, 4);
    const finish = position("world1-finish-gate");
    const crossing = drive([second[0], 0, finish[2]], () => Math.abs(ball().position[2] - finish[2]) < .7 && Math.abs(ball().physics.linearVelocity[2]) < 1, 400, 5);
    const win = drive(finish, () => api.rules.status().phase === "complete", 900, 7);
    const visual = world.getEntityObject("world1-elevator").position.toArray();
    const queried = position("world1-elevator");
    const visualError = Math.hypot(...visual.map((v,i) => v - queried[i]));
    const doc = api.exportDocument(), reloaded = api.load(doc);
    api.pause(true);
    return { entityCount, models: models.map(m => ({id:m.id, collider:m.physics.collider.effective})),
      triangles, materialNames:[...materialNames].sort(), initial: {checkpoints:initial.checkpointCount, collectibles:initial.collectibleCount},
      openingSeparation: Math.abs(first[0] - second[0]), firstLanded, lowerReached, onLift, settled, docked, carriedDistance,
      onDeck, crossing, win, visualError, trace, docCarriesRules:Boolean(doc.rules), reloadOk:reloaded.ok,
      reloadEntityCount:api.state().entities.length };
  });
  await page.waitForFunction(() => window.__GRAPHYSX__.query({tag:"archive-mesh"}).length === 5 &&
    window.__GRAPHYSX__.query({tag:"archive-mesh"}).every(model=>model.asset?.status==="ready" && model.physics?.collider?.effective !== "pending"));
  await page.evaluate(() => {
    const host = window.__GRAPHYSX_HOST__;
    host.chaseTargetId = null;
    host.frameView([-45, 46, -27], [15, -12, 30], 0);
  });
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.screenshot({path:path.join(ART,"world1.png")});
  const r = out.run;
  assert.equal(r.models.length,5);
  assert.equal(r.triangles,528);
  assert.deepEqual(r.materialNames,["Material.002","Material.003","Material.004","Material.004.000"]);
  assert.deepEqual(r.initial,{checkpoints:2,collectibles:0});
  assert.ok(r.openingSeparation > 11 && r.openingSeparation < 12);
  for (const step of ["firstLanded","lowerReached","onLift","settled","docked","onDeck","crossing","win"]) assert.equal(r[step],true,step);
  assert.ok(r.carriedDistance > 17, "The ball rode the elevator");
  assert.ok(r.visualError < .002);
  assert.equal(r.docCarriesRules,true);
  assert.equal(r.reloadOk,true);
  assert.equal(r.reloadEntityCount,r.entityCount);
  assert.deepEqual(errors,[]);
  out.passed = true;
} catch (error) { out.fatal = String(error); await page.screenshot({path:path.join(ART,"world1-failure.png")}).catch(()=>{}); }
finally { await browser.close(); }
console.log(JSON.stringify({...out,errors},null,2));
process.exit(out.passed ? 0 : 1);
