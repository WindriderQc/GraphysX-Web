import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { importBrowserModule } from "../test/support/import-browser-module.mjs";

const { RapierPhysicsEngine } = await importBrowserModule(new URL("../src/physics/rapier-physics-engine.ts", import.meta.url));
const { scene3dPlayerEntities } = await importBrowserModule(new URL("../src/scene3d-host-scene.ts", import.meta.url));
const { SUZANNE_AIRFRAME_ID, suzanneAirplaneEntities } = await importBrowserModule(new URL("../src/suzanne-airplane-scene.ts", import.meta.url));
const [sourceFile, outputFile] = process.argv.slice(2);
const native = JSON.parse(await readFile(sourceFile ?? new URL("./fixtures/suzanne-contacts.json", import.meta.url), "utf8"));
assert.equal(native.version, 314);
const scale = 2.4;
const rotation = { x: 0, y: 0, z: 0, w: 1 };
const vec = ([x, y, z]) => ({ x, y, z });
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
const airframe = JSON.parse(await readFile(new URL("../src/content/suzanne-airframe.json", import.meta.url), "utf8"));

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

async function simulate(scenario, tuning, units = scale) {
  const scaled = (tuple, factor = units) => vec(tuple.map(value => value * factor));
  const engine = new RapierPhysicsEngine({ gravity: { x: 0, y: -scenario.gravity * units, z: 0 } });
  try {
    engine.createBody({
      mode: "static", material: scenario.wall ? tuning.wall : tuning.ground,
      transform: { position: scaled(scenario.surfacePosition), rotation },
      shapes: [{ kind: "box", halfExtents: scaled(scenario.surfaceSize, units / 2) }],
    });
    const ball = engine.createBody({
      mode: "dynamic", mass: 1, material: tuning.ball,
      ...(tuning.ball.principalInertia && { principalInertia: vec(tuning.ball.principalInertia) }),
      linearDamping: tuning.ball.linearDamping, angularDamping: tuning.ball.angularDamping,
      transform: { position: scaled(scenario.initialPosition), rotation },
      linearVelocity: scaled(scenario.initialVelocity),
      shapes: [{ kind: "sphere", radius: native.radius * units }],
    });
    const samples = [];
    const pose = { position: vec([0, 0, 0]), rotation: { ...rotation } };
    const velocity = vec([0, 0, 0]), omega = vec([0, 0, 0]), contacts = [];
    const nativeUnits = value => [value.x, value.y, value.z].map(component => component / units);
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

function simulateAirframe({ name, start, speed }, mesh, physics, restitution, damping) {
  const scaled = tuple => vec(tuple.map(value => value * scale));
  const engine = new RapierPhysicsEngine({ gravity: vec([0, 0, 0]) });
  try {
    const aircraft = engine.createBody({
      mode: "dynamic", mass: physics.mass, material: { id: "airframe", friction: physics.friction, restitution },
      principalInertia: vec(physics.principalInertia), linearDamping: physics.linearDamping, angularDamping: physics.angularDamping,
      transform: { position: vec([0, 0, 0]), rotation },
      shapes: [{ kind: "convex", vertices: mesh.positions.map(value => value * scale) }],
    });
    const ball = engine.createBody({
      mode: "dynamic", mass: 1, material: current.ball, principalInertia: vec(current.ball.principalInertia),
      linearDamping: damping, angularDamping: damping,
      transform: { position: scaled(start), rotation }, linearVelocity: scaled(speed),
      shapes: [{ kind: "sphere", radius: native.radius * scale }],
    });
    const contacts = [], linear = vec([0, 0, 0]), angular = vec([0, 0, 0]);
    const sample = body => {
      engine.readLinearVelocity(body, linear);
      engine.readAngularVelocity(body, angular);
      return { forward: linear.z / scale, spin: Math.hypot(angular.x, angular.y, angular.z) };
    };
    for (let tick = 1; tick <= 70; tick++) {
      engine.step(1 / 60);
      engine.readContacts(ball, contacts);
      if (contacts.includes(aircraft)) {
        return { tick, aircraft: sample(aircraft), ball: sample(ball) };
      }
    }
    throw new Error(`No contact with the aircraft hull for ${name}`);
  } finally { engine.dispose(); }
}

// Replay the Windows DLL against its original vertex-cloud study. The current
// scene is checked independently against the archived C++ engine below.
function compareLegacyAirframe() {
  const { physics: body } = suzanneAirplaneEntities().find(item => item.id === SUZANNE_AIRFRAME_ID);
  const mesh = airframe.hull, damping = airframe.native.damping;
  const physics = { ...body, linearDamping: damping, angularDamping: damping, restitution: .12 ** 2 / current.ball.restitution };
  return airframe.impacts.map(scenario => {
    const { name, impact } = scenario;
    const newton = {
      tick: impact.tick,
      aircraft: { forward: impact.aircraft.velocity[2], spin: Math.hypot(...impact.aircraft.omega) },
      ball: { forward: impact.ball.velocity[2], spin: Math.hypot(...impact.ball.omega) },
    };
    const literal = simulateAirframe(scenario, mesh, physics, airframe.native.elasticity ** 2 / current.ball.restitution, damping);
    const rapier = simulateAirframe(scenario, mesh, physics, physics.restitution, damping);
    const speedError = result => Math.abs(result.aircraft.forward - newton.aircraft.forward) + Math.abs(result.ball.forward - newton.ball.forward);
    assert.ok(Math.abs(rapier.tick - newton.tick) <= 1, `${name} contact tick`);
    assert.ok(speedError(rapier) < .15 && speedError(rapier) < speedError(literal), `${name} momentum transfer`);
    assert.ok(Math.abs(rapier.aircraft.spin - newton.aircraft.spin) < .1, `${name} hull spin`);
    return { name, newton, literal, rapier };
  });
}

if (native.host === "ArduinoGUI") {
  const { arduinoContacts } = await importBrowserModule(new URL("../src/arduino-native-scene.ts", import.meta.url));
  const rows = [];
  for (const [levelIndex, units] of [[0, 2.4], [1, 2.4], [2, 1]]) {
    const tuning = arduinoContacts(units, levelIndex);
    for (const [id, params] of Object.entries(tuning)) params.id = id;
    for (const scenario of native.cases) {
      const reference = scenario.samples ? summarize(scenario.samples, scenario.wall) : scenario.newton;
      const actual = await simulate(scenario, tuning, units);
      const reboundTolerance = levelIndex === 0 && !scenario.wall ? .02 : .03;
      assert.ok(Math.abs(reference.rebound - actual.rebound) < reboundTolerance, scenario.name + " rebound");
      assert.ok(Math.abs(reference.spin - actual.spin) < .6, scenario.name + " spin");
      rows.push({ level: levelIndex + 1, units, name: scenario.name, bounce: reference.rebound, rapier: actual.rebound, spin: reference.spin, rapierSpin: actual.spin });
    }
  }
  console.table(rows);
  if (outputFile) await writeFile(outputFile, JSON.stringify(rows, null, 2) + "\n");
} else await compareSuzanne();

async function compareSuzanne() {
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
  const aircraft = compareLegacyAirframe();
  const { compareExtremes, compareLanding } = await import("./probe-suzanne-extremes.mjs");
  const config = { RapierPhysicsEngine, current, airframe, scale,
    plane: suzanneAirplaneEntities().find(item => item.id === SUZANNE_AIRFRAME_ID) };
  const extremes = compareExtremes(config), landing = compareLanding(config);
  if (outputFile) await writeFile(outputFile, JSON.stringify({
    newtonVersion: native.version, scale, groups: native.cases[0].groups, current, cases, aircraft, extremes, landing,
  }, null, 2) + "\n");
  console.table(cases.map(({ name, newton, rapierBefore, rapierAfter }) => ({
    name, newtonBounce: newton.rebound.toFixed(3), before: rapierBefore?.rebound.toFixed(3), after: rapierAfter?.rebound.toFixed(3),
    newtonSpin: newton.spin.toFixed(3), beforeSpin: rapierBefore?.spin.toFixed(3), afterSpin: rapierAfter?.spin.toFixed(3),
  })));
  console.log(JSON.stringify(aircraft, null, 2));
}
