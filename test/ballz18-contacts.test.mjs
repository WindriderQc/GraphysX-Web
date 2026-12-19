import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { course, digest, trials } from "../scripts/probe-ballz18.mjs";

const reference = JSON.parse(readFileSync(new URL("./fixtures/ballz18/physx.json", import.meta.url)));
const { RapierPhysicsEngine } = await importBrowserModule(new URL("../src/physics/rapier-physics-engine.ts", import.meta.url));
const { buildBallz18 } = await importBrowserModule(new URL("../src/ballz18-scene.ts", import.meta.url));
const source = JSON.parse(readFileSync(new URL("../public/assets/ports/archive-ballz18.json", import.meta.url)));
const scene = buildBallz18(source);
const get = name => scene.entities.find(e => e.id === "ballz18-" + name);
const vec = ([x,y,z]) => ({x,y,z});
const rotation = {x:0,y:0,z:0,w:1};
function simulate(trial, ticks, legacy = false) {
  const engine = new RapierPhysicsEngine({gravity:vec([0,trial.gravity,0])});
  const create = (entity, shape, position, velocity = [0,0,0]) => {
    const { friction, restitution, ...physics } = entity.physics;
    return engine.createBody({
      ...physics, shapes:[shape], material:{id:entity.id, friction, restitution},
      bounceThreshold:!legacy && entity.tags.includes("ballz18-unity-contact") ? 2 : undefined,
      transform:{ position:vec(position), rotation }, linearVelocity:vec(velocity),
    });
  };
  try {
    const sphere = {kind:"sphere", radius:get("player").geometry.radius};
    if (trial.target === "ball") create(get("rival"), sphere, [0,0,0]);
    else if (trial.target === "box") create(get("wood"), {kind:"box",halfExtents:vec([1,1,1])}, source.source.cube.position);
    else create(get("level-0"), course, [0,0,0]);
    if (trial.target === "mixed") create(get("rival"), sphere, [trial.position[0]+trial.velocity[0]*.1+1,.6,0]);
    const body = create(get("player"), sphere, trial.position, trial.velocity);
    const pose = {position:{},rotation:{}}, speed = {}, spin = {};
    for (let i = 0; i < ticks; i++) {
      if (trial.target === "drive") {
        engine.readTransform(body,pose);
        for (const sign of [1,-1]) engine.applyImpulse(body,vec([0,0,sign*.05]),{...pose.position,y:pose.position.y + sign});
      }
      const dt = legacy ? 1/60 : .02;
      engine.step(dt,{fixedTimeStep:dt});
    }
    engine.readTransform(body,pose);
    engine.readLinearVelocity(body,speed);
    engine.readAngularVelocity(body,spin);
    return [ticks,...[pose.position,speed,spin].flatMap(({x,y,z})=>[x,y,z])];
  } finally { engine.dispose(); }
}
test("the old 60 Hz pair already works at speed but bounces on a soft landing", () => {
  for (const speed of [1.9,4]) {
    const drop = trials.find(t=>t.name==="track-"+speed);
    assert.ok(Math.abs(simulate(drop,9,true)[5] - speed * .25) < .001);
    assert.ok(Math.abs(simulate(drop,7)[5] - (speed > 2 ? speed * .25 : 0)) < .001);
  }
});

test("Level01 matches isolated PhysX contact samples within the measured tolerance", () => {
  assert.equal(digest, reference.inputSha256);
  assert.equal(trials.length,22);
  for (const trial of trials) {
    const expected = reference.samples[trial.name];
    const sample = simulate(trial,expected[0]);
    if (trial.target === "mixed") {
      // The track and the second rubber sphere start five steps away.
      // PhysX and Rapier solve the coupled friction constraints differently.
      const error = start => Math.hypot(...sample.slice(start,start+3).map((v,i)=>v-expected[start+i]));
      assert.ok(error(1) < .03 && error(4) < .41 && error(7) < .86, trial.name);
      if (trial.name === "mixed-4-1.9") {
        assert.ok(Math.abs(sample[5]) < .14 && Math.abs(sample[9]-expected[9]) < .01);
      }
      if (trial.name.endsWith("-4")) assert.ok(Math.abs(sample[5]-1) < .03);
      continue;
    }
    // Compare all three components of position, velocity and spin. The drop is
    // sampled during the first rebound. Rolling contacts accumulate solver drift.
    const limits = trial.name === "drive" ? [.01,.1,.09] :
      ["player","rival"].includes(trial.name) ? [.03,.055,.001] : [.005,.002,.01];
    for (let i = 1; i < sample.length; i++) {
      assert.ok(Math.abs(sample[i] - expected[i]) <= limits[Math.floor((i-1)/3)],
        `${trial.name} component ${i}: ${sample[i]} vs ${expected[i]}`);
    }
  }
});
