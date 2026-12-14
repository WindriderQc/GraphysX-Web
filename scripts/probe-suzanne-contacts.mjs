import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { importBrowserModule } from "../test/support/import-browser-module.mjs";

const { RapierPhysicsEngine } = await importBrowserModule(new URL("../src/physics/rapier-physics-engine.ts", import.meta.url));
const { scene3dPlayerEntities } = await importBrowserModule(new URL("../src/scene3d-host-scene.ts", import.meta.url));
const [sourceFile, outputFile] = process.argv.slice(2);
const native = JSON.parse(await readFile(sourceFile ?? new URL("./fixtures/suzanne-contacts.json", import.meta.url), "utf8"));
assert.equal(native.version, 314);
const scale = 2.4;
const rotation = { x: 0, y: 0, z: 0, w: 1 };
const vec = ([x, y, z]) => ({ x, y, z });
const scaled = (tuple, factor = scale) => vec(tuple.map(value => value * factor));
const coefficients = (id, friction, restitution) => ({ id, friction, restitution });

const previous = {
  ball: coefficients("ball", .55, .5), ground: coefficients("ground", .45, .05), wall: coefficients("wall", .32, .08),
};
const [player, floor, wall] = scene3dPlayerEntities([
  { id: "ball", type: "sphere", physics: { mode: "dynamic", material: "ball" }, steering: {} },
  { id: "ground", type: "box", physics: { mode: "static", material: "ground" }, tags: ["floor"] },
  { id: "wall", type: "box", physics: { mode: "dynamic", material: "wall" }, tags: ["wall"] },
], "ball");
const current = {
  ball: { id: "ball", ...player.physics },
  ground: { id: "ground", ...floor.physics },
  wall: { id: "wall", ...wall.physics },
};

function summarize(samples, wall) {
  const axis = wall ? 0 : 1;
  const outward = wall ? -1 : 1;
  const tangent = wall ? 2 : 0;
  const firstContact = samples.find(sample => sample.contacts > 0);
  const index = samples.findIndex((sample, i) => i > 0 && sample.velocity[axis] * outward > .01);
  if (index < 1) throw new Error("Expected a rebound of the moving sphere");
  const before = samples[index - 1], after = samples[index];
  return {
    firstContact: firstContact?.step ?? null,
    firstBounce: after.step,
    incomingNormal: -before.velocity[axis] * outward,
    outgoingNormal: after.velocity[axis] * outward,
    rebound: -after.velocity[axis] / before.velocity[axis],
    tangentRetention: before.velocity[tangent] === 0 ? null : after.velocity[tangent] / before.velocity[tangent],
    spin: Math.hypot(...after.omega),
    apexOverRest: wall ? null : Math.max(...samples.slice(index).map(sample => sample.position[1])) - native.radius,
  };
}

async function simulate(scenario, tuning) {
  // The probe uses equivalent gravity at x2.4 to isolate contact response.
  // The playable scenes keep their authored gravity.
  const engine = new RapierPhysicsEngine({ gravity: { x: 0, y: -scenario.gravity * scale, z: 0 } });
  try {
    engine.createBody({
      mode: "static", material: scenario.wall ? tuning.wall : tuning.ground,
      transform: { position: scaled(scenario.surfacePosition), rotation },
      shapes: [{ kind: "box", halfExtents: scaled(scenario.surfaceSize, scale / 2) }],
    });
    const ball = engine.createBody({
      mode: "dynamic", mass: 1, material: tuning.ball,
      ...(tuning.ball.principalInertia && { principalInertia: vec(tuning.ball.principalInertia) }),
      linearDamping: tuning.ball.linearDamping, angularDamping: tuning.ball.angularDamping,
      transform: { position: scaled(scenario.initialPosition), rotation },
      linearVelocity: scaled(scenario.initialVelocity),
      shapes: [{ kind: "sphere", radius: native.radius * scale }],
    });
    const samples = [];
    const pose = { position: vec([0, 0, 0]), rotation: { ...rotation } };
    const velocity = vec([0, 0, 0]), omega = vec([0, 0, 0]), contacts = [];
    const nativeUnits = value => [value.x, value.y, value.z].map(component => component / scale);
    const count = scenario.samples?.length ?? scenario.sampleCount;
    for (let step = 0; step < count; step++) {
      if (step > 0) engine.step(1 / 60);
      engine.readTransform(ball, pose);
      engine.readLinearVelocity(ball, velocity);
      engine.readAngularVelocity(ball, omega);
      engine.readContacts(ball, contacts);
      samples.push({ step, position: nativeUnits(pose.position), velocity: nativeUnits(velocity), omega: [omega.x, omega.y, omega.z], contacts: contacts.length });
    }
    return summarize(samples, scenario.wall);
  } finally { engine.dispose(); }
}

const cases = [];
for (const scenario of native.cases) {
  const newton = scenario.samples ? summarize(scenario.samples, scenario.wall) : scenario.newton;
  const rapierBefore = scenario.resolveElasticityIds ? null : await simulate(scenario, previous);
  const rapierAfter = scenario.resolveElasticityIds ? null : await simulate(scenario, current);
  if (rapierAfter) {
    const reboundError = Math.abs(rapierAfter.rebound - newton.rebound);
    assert.ok(reboundError < .035 && reboundError < Math.abs(rapierBefore.rebound - newton.rebound),
      `${scenario.name} rebound differs from the Newton probe: ${reboundError}`);
    if (newton.tangentRetention !== null) {
      assert.ok(Math.abs(rapierAfter.tangentRetention - newton.tangentRetention) < .025, scenario.name + " tangential speed");
      assert.ok(Math.abs(rapierAfter.spin - newton.spin) < .8, scenario.name + " angular speed");
    }
    if (newton.apexOverRest !== null) {
      assert.ok(Math.abs(rapierAfter.apexOverRest - newton.apexOverRest) < .02, scenario.name + " rebound height");
    }
  }
  cases.push({ name: scenario.name, newton, rapierBefore, rapierAfter });
}
const byName = name => cases.find(entry => entry.name === name).newton.rebound;
assert.ok(byName("floor-resolved-id-control") > byName("floor") + .05);
assert.ok(byName("wall-resolved-id-control") < byName("wall") - .025);
if (outputFile) await writeFile(outputFile, JSON.stringify({
  newtonVersion: native.version, scale, groups: native.cases[0].groups, current, cases,
}, null, 2) + "\n");
console.table(cases.map(({ name, newton, rapierBefore, rapierAfter }) => ({
  name, newtonBounce: newton.rebound.toFixed(3), before: rapierBefore?.rebound.toFixed(3), after: rapierAfter?.rebound.toFixed(3),
  newtonSpin: newton.spin.toFixed(3), beforeSpin: rapierBefore?.spin.toFixed(3), afterSpin: rapierAfter?.spin.toFixed(3),
})));
