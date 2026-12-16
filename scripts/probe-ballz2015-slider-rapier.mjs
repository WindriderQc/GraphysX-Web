import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { importBrowserModule } from "../test/support/import-browser-module.mjs";

const runtime = file => importBrowserModule(new URL(file, import.meta.url));
const { RapierPhysicsEngine } = await runtime("../src/physics/rapier-physics-engine.ts");
const {
  Ballz2015SliderDrive, ballz2015LiftJoint, ballz2015LiftPhysics, ballz2015LiftTrial, ballz2015LiftVelocity,
} = await runtime("../src/ballz2015-slider.ts");
const source = JSON.parse(await readFile(new URL("../server/ballz2015-host.json", import.meta.url), "utf8"));
const native = JSON.parse(await readFile(new URL("./fixtures/prototypes/ballz2015-slider-newton.json", import.meta.url), "utf8"));
assert.equal(native.version, 314);
const { elevator } = source;
const vec = ([x, y, z]) => ({ x, y, z });
const reflect = ([x, y, z]) => vec([x, y, -z]);
const rotation = { x: 0, y: 0, z: 0, w: 1 };
const coefficients = ({ friction, restitution }) => ({ id: `elevator:${friction}:${restitution}`, friction, restitution });
const pose = position => ({ position, rotation: { ...rotation } });
const half = size => vec(size.map(component => component / 2));
const initialVelocity = {
  "snapshot-side": [0, 0, 3],
  "lower-foot": [0, -2, -3],
};
const summary = scenario => ({
  firstBallContact: scenario.firstBallContact,
  firstFootContact: scenario.firstFootContact,
  firstDrive: scenario.firstDrive,
  lastDrive: scenario.lastDrive,
  gateTick: scenario.gateTick,
  ...("firstMotion" in scenario && { firstMotion: scenario.firstMotion }),
  minY: scenario.minY,
  maxZ: scenario.maxZ,
  atOneSecond: scenario.samples.find(sample => sample.tick === native.physicsHz)?.platform.position,
});

function probe(scenario, frequency) {
  const engine = new RapierPhysicsEngine();
  try {
    const dt = 1 / frequency;
    const { platform: platformTuning, foot: footTuning } = ballz2015LiftPhysics(scenario.bound);
    const platform = engine.createBody({
      ...platformTuning, material: coefficients(platformTuning), principalInertia: vec(platformTuning.principalInertia),
      transform: pose(reflect(scenario.start)),
      shapes: [{ kind: "box", halfExtents: half(elevator.size) }],
      linearVelocity: reflect(initialVelocity[scenario.name] ?? [0, 0, 0]),
      angularVelocity: vec([0, 0, 0]),
    });
    const foot = engine.createBody({
      mode: "static", material: coefficients(footTuning), transform: pose(reflect(elevator.footPosition)),
      shapes: [{ kind: "box", halfExtents: half(elevator.footSize) }],
    });
    engine.createJoint(platform, foot, {
      kind: "prismatic", anchorOnFirst: vec([0, 0, 0]), anchorOnSecond: vec(ballz2015LiftJoint.anchorB),
      axis: vec(ballz2015LiftJoint.axis),
    });

    const ballTuning = ballz2015LiftTrial(scenario.bound).ball.physics;
    const ball = scenario.radius > 0 ? engine.createBody({
      ...ballTuning, material: coefficients(ballTuning), principalInertia: vec(ballTuning.principalInertia),
      transform: pose(reflect(scenario.initialBall)),
      shapes: [{ kind: "sphere", radius: scenario.radius }],
      ...(scenario.name === "snapshot-side" && { linearVelocity: reflect(initialVelocity[scenario.name]) }),
    }) : null;
    const motor = new Ballz2015SliderDrive();
    const contacts = [];
    const transform = pose(vec(scenario.start));
    const samples = [];
    let minY = scenario.start[1], maxZ = scenario.start[2];
    let firstBallContact = null, firstFootContact = null, firstDrive = null, lastDrive = null, gateTick = null, firstMotion = null;
    const finalTick = scenario.samples.at(-1).tick / native.physicsHz * frequency;
    for (let step = 0; step <= finalTick; step++) {
      const tick = step * native.physicsHz / frequency;
      engine.readTransform(platform, transform);
      const { x, y, z } = transform.position;
      minY = Math.min(minY, y);
      maxZ = Math.max(maxZ, -z);
      if (firstMotion === null && Math.abs(z + scenario.start[2]) > .01) firstMotion = tick;
      engine.readContacts(platform, contacts);
      if (ball && contacts.includes(ball)) firstBallContact ??= tick;
      if (contacts.includes(foot)) firstFootContact ??= tick;

      if (tick % (native.physicsHz / native.controlHz) === 0) {
        if (scenario.bound) {
          const result = motor.step(engine, platform, ball, z);
          if (result === "driving") {
            firstDrive ??= tick;
            lastDrive = tick;
          }
          if (result === "released") gateTick ??= tick;
        } else if (scenario.name === "unloaded-gate" && gateTick === null) {
          if (z <= -elevator.gateZ) gateTick = tick;
          else {
            engine.writeLinearVelocity(platform, ballz2015LiftVelocity);
            firstDrive ??= tick;
            lastDrive = tick;
          }
        }
      }
      if (tick % native.physicsHz === 0) {
        const rotated = transform.rotation;
        const lineError = Math.abs(y - elevator.position[1] - (-z - elevator.position[2]) * (2 / 3));
        assert.ok(Math.abs(x) < .025 && lineError < .065, scenario.name + " stays on the slider axis");
        assert.ok(Math.hypot(rotated.x, rotated.y, rotated.z) < .035, scenario.name + " keeps the platform level");
        samples.push({ tick, platform: { position: [x, y, -z] } });
      }
      if (step < finalTick) engine.step(dt, { fixedTimeStep: dt, maxSubSteps: 1 });
    }
    return { firstBallContact, firstFootContact, firstDrive, lastDrive, gateTick, minY, maxZ, firstMotion, samples };
  } finally {
    engine.dispose();
  }
}

const comparison = native.cases.map(scenario => ({
  name: scenario.name,
  newton: summary(scenario),
  rapier: summary(probe(scenario, native.physicsHz)),
  web: summary(probe(scenario, native.controlHz)),
}));
function near(actual, expected, tolerance, label) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance, `${label}: ${actual} vs ${expected}`);
}

const cases = Object.fromEntries(comparison.map(entry => [entry.name, entry]));
for (const engine of ["rapier", "web"]) {
  const empty = cases.empty[engine];
  near(empty.minY, cases.empty.newton.minY, .01, engine + " unloaded idle");
  near(empty.maxZ, cases.empty.newton.maxZ, .01, engine + " unloaded position");

  const top = cases["snapshot-top"];
  near(top[engine].firstBallContact, top.newton.firstBallContact, 2, engine + " top contact tick");
  near(top[engine].firstFootContact, top.newton.firstFootContact, 4, engine + " foot contact after the drop");
  near(top[engine].minY, top.newton.minY, .04, engine + " loaded landing height");
  assert.equal(top[engine].firstDrive, null, engine + " unbound contact never starts the motor");

  const side = cases["snapshot-side"];
  assert.ok(side[engine].firstMotion > 0 && side[engine].firstMotion <= side.newton.firstBallContact + 4,
    engine + " side impact starts moving the plate");
  assert.ok(side[engine].maxZ > 11.5 && side[engine].maxZ < 13.5, engine + " side impulse travels up the rail");

  const ride = cases["linked-ride"];
  near(ride[engine].firstDrive, ride.newton.firstDrive, 2, engine + " contact starts the older controller");
  near(ride[engine].atOneSecond[2], ride.newton.atOneSecond[2], .1, engine + " first second of the contact-driven ascent");
  assert.equal(ride[engine].gateTick, null, engine + " ball slips off before reaching the gate from the bottom");

  const gate = cases["linked-gate"];
  near(gate[engine].gateTick, gate.newton.gateTick, 4, engine + " contact-driven cutoff time");
  assert.ok(gate[engine].lastDrive < gate[engine].gateTick && gate[engine].maxZ > 40.2, engine + " cutoff lets the plate coast through the gate");
  near(gate[engine].maxZ, gate.newton.maxZ, .18, engine + " loaded gate overrun");

  const unloaded = cases["unloaded-gate"];
  near(unloaded[engine].gateTick, unloaded.newton.gateTick, 14, engine + " unloaded cutoff time");
  near(unloaded[engine].maxZ, unloaded.newton.maxZ, .1, engine + " unloaded coast");

  const landing = cases["lower-foot"];
  near(landing[engine].firstFootContact, landing.newton.firstFootContact, 4, engine + " lower foot contact tick");
  near(landing[engine].minY, landing.newton.minY, .04, engine + " lower mechanical stop");
}

const result = JSON.stringify({ newtonVersion: native.version, cases: comparison }, null, 2) + "\n";
if (process.argv[2]) await writeFile(process.argv[2], result);
console.log(result.trimEnd());
