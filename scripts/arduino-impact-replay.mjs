import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Euler, Matrix4, Quaternion } from "three";
import { courseFromScene } from "./arduino-lap-replay.mjs";

export const impacts = JSON.parse(readFileSync(new URL("./fixtures/arduino-group-impacts.json", import.meta.url)));
export const cokeContacts = JSON.parse(readFileSync(new URL("./fixtures/arduino-coke-contacts.json", import.meta.url)));
export const canPlatformContacts = JSON.parse(readFileSync(new URL("./fixtures/arduino-can-platform.json", import.meta.url)));

export function prepareImpact(document, trial, isolated = false) {
  const scene = structuredClone(document);
  const { ball, floor, walls, scale, toSource } = courseFromScene(scene);
  assert.equal(scene.rules.presentation.sourceId, "arduino-level" + trial.level);
  const cans = trial.level === 3;
  assert.equal(walls.length, trial.blocks);
  const origin = toSource([0, 0, 0]);
  const position = point => point.map((value, axis) => (value - origin[axis]) * scale);
  ball.transform.position = position(trial.start);
  ball.physics.linearVelocity = trial.velocity.map(v => v * scale);
  ball.physics.angularVelocity = trial.spin;
  const targets = trial.initial.map((point, i) => {
    const id = cans ? "arduino-coke-" + (trial.initial.length === 1 ? 4 : i + 1) : "arduino-human-" + (i + 1);
    const target = scene.entities.find(e => e.id === id);
    if (cans && trial.initial.length === 10) {
      assert.deepEqual(toSource(target.transform.position), point);
    } else {
      target.transform.position = position(point);
    }
    // Within one microradian of the probe's +Z force, until update 21.
    if (!cans) target.steering.wander.seed = 8681745;
    return target;
  });
  if (isolated) {
    delete ball.steering;
    scene.entities = [floor, ...walls, ball, ...targets];
    scene.environment = { ground: { visible: false }, physics: scene.environment.physics };
    delete scene.rules;
  } else if (!cans) {
    // Keep the other wandering actors on the board but clear the measurement lane.
    for (let i = targets.length; i < 10; i++) {
      scene.entities.find(e => e.id === "arduino-human-" + (i + 1)).transform.position = position([2, 2.5, 4 + i]);
    }
  }
  return { scene, ids: [ball.id, ...targets.map(e => e.id)], origin, scale, sampleTicks: trial.samples.map(sample => sample.tick) };
}

// This function also runs inside Chromium through page.evaluate.
export function measureImpact({ scene, ids, origin, scale, sampleTicks = [12, 20] }, api = window.__GRAPHYSX__) {
  const check = result => { if (!result.ok) throw Error(result.error); };
  check(api.load(scene));
  api.pause(true);
  const firstMotion = ids.slice(1).map(() => 0);
  const peakSpin = ids.slice(1).map(() => 0);
  const samples = [];
  for (let tick = 1; tick <= sampleTicks.at(-1); tick++) {
    check(api.step(1 / 60));
    const states = api.query({ ids });
    const [ball, ...targets] = ids.map(id => {
      const { position, physics, rotationDegrees } = states.find(e => e.id === id);
      return {
        position: position.map((v, i) => v / scale + origin[i]),
        velocity: physics.linearVelocity.map(v => v / scale),
        omega: physics.angularVelocity,
        rotationDegrees,
      };
    });
    // A response threshold, distinct from Newton's active contact manifolds.
    targets.forEach(({ velocity, omega }, i) => {
      if (!firstMotion[i] && Math.hypot(velocity[0], velocity[2]) > .6) firstMotion[i] = tick;
      peakSpin[i] = Math.max(peakSpin[i], Math.hypot(...omega));
    });
    if (sampleTicks.includes(tick)) samples.push({ tick, ball, targets });
  }
  return { firstMotion, peakSpin, samples, lap: api.rules.status()?.lap };
}

// Newton's cylinder axis is X; the Web cylinder's local axis is Y.
export function newtonBodyRotation(basis, cylinder = false) {
  const [a, b, c, d, e, f, g, h, i] = basis;
  const cols = cylinder ? [-d, -e, -f, a, b, c, g, h, i] : basis;
  return new Quaternion().setFromRotationMatrix(new Matrix4().set(
    cols[0], cols[3], cols[6], 0,
    cols[1], cols[4], cols[7], 0,
    cols[2], cols[5], cols[8], 0,
    0, 0, 0, 1,
  )).normalize();
}

export function canRotationError(basis, rotationDegrees) {
  const actual = new Quaternion().setFromEuler(new Euler(...rotationDegrees.map(value => value * Math.PI / 180)));
  return actual.angleTo(newtonBodyRotation(basis, true)) * 180 / Math.PI;
}

// Peak speed is measured on every Rapier tick, including between the native
// trace's retained sample frames.
export function summarizeCanSpin(trial, replay) {
  const nativeSamplePeak = Math.max(...trial.samples.flatMap(s => s.targets.map(t => Math.hypot(...t.omega))));
  const peak = Math.max(...replay.peakSpin);
  const errors = replay.samples.flatMap((sample, i) => sample.targets.map((target, j) =>
    Math.hypot(...target.omega.map((value, axis) => value - trial.samples[i].targets[j].omega[axis]))));
  const rms = Math.sqrt(errors.reduce((sum, error) => sum + error ** 2, 0) / errors.length);
  const poseErrors = replay.samples.flatMap((sample, i) => sample.targets.map((target, j) => {
    const expected = trial.samples[i].targets[j];
    return {
      angle: canRotationError(expected.basis, target.rotationDegrees),
      position: Math.hypot(...target.position.map((value, axis) => value - expected.position[axis])),
    };
  }));
  const meanSquareRoot = key => Math.sqrt(poseErrors.reduce((sum, error) => sum + error[key] ** 2, 0) / poseErrors.length);
  return { name: trial.name, nativeSamplePeak, peak, rms, rotationRmsDegrees: meanSquareRoot("angle"),
    positionRms: meanSquareRoot("position"), firstMotion: replay.firstMotion };
}

export function checkCanSpin(trial, replay) {
  const limit = Math.PI / 4 * 60;
  const result = summarizeCanSpin(trial, replay);
  assert.equal(replay.samples.length, trial.samples.length, trial.name);
  // Query components are rounded to milliradians/s.
  assert.ok(result.peak <= limit + .003, trial.name + " angular speed " + result.peak);
  assert.ok(result.nativeSamplePeak <= limit + .003, trial.name + " native angular speed");
  if (trial.name === "fast-stack-z") assert.ok(result.rotationRmsDegrees < 16, JSON.stringify(result));
  if (trial.contacts.length) {
    const first = trial.contacts[0];
    for (const index of first.touching) assert.equal(replay.firstMotion[index], first.tick, trial.name);
  }
  return result;
}

export function canPlatformErrors(trial, replay) {
  assert.deepEqual(replay.samples.map(sample => sample.tick), trial.samples.map(sample => sample.tick));
  const errors = replay.samples.map((sample, i) => Math.hypot(...sample.targets[0].position
    .map((value, axis) => value - trial.samples[i].targets[0].position[axis])));
  const last = replay.samples.at(-1).targets[0];
  return {
    rms: Math.sqrt(errors.reduce((sum, error) => sum + error ** 2, 0) / errors.length),
    end: errors.at(-1),
    position: last.position,
    peakSpin: replay.peakSpin[0],
  };
}

export function checkCanLanding(trial, replay) {
  const result = canPlatformErrors(trial, replay);
  assert.equal(trial.name, "drop-center");
  const contact = trial.samples.find(sample => sample.tick === trial.firstSupport);
  assert.equal(trial.firstSupport, 32);
  assert.equal(contact.contacts.length, 1);
  assert.equal(contact.contacts[0].points.length, 6);
  const rebound = replay.samples.find(sample => sample.tick === trial.firstSupport).targets[0];
  assert.ok(Math.abs(rebound.velocity[1] - contact.targets[0].velocity[1]) < .2);
  assert.ok(result.rms < .04 && result.end < .01, JSON.stringify(result));
  assert.ok(result.peakSpin < .15, JSON.stringify(result));
  return result;
}

export function checkImpact(trial, replay) {
  const { name, contacts, initial, level } = trial;
  assert.equal(replay.samples.length, trial.samples.length);
  const cans = level === 3;
  const indices = [...new Set(contacts.flatMap(c => c.touching))];
  const expected = initial.map((_, i) => contacts.find(c => c.touching.includes(i))?.tick ?? 0);
  // The staggered control responds one tick sooner in Rapier.
  if (name === "staggered") expected[1]--;
  assert.deepEqual(replay.firstMotion, expected, name);
  const errors = [];
  for (const [i, sample] of trial.samples.entries()) {
    const actual = replay.samples[i];
    assert.equal(actual.tick, sample.tick);
    const error = (a, b) => ["position", "velocity", "omega"].map(key =>
      Math.hypot(...a[key].map((v, axis) => v - b[key][axis])));
    const ball = error(actual.ball, sample.ball);
    const targets = (indices.length ? indices : [0]).map(j => error(actual.targets[j], sample.targets[j]));
    const worst = [0, 1, 2].map(k => Math.max(...targets.map(row => row[k])));
    const within = (values, limits) => values.forEach((value, k) =>
      assert.ok(value < limits[k], name + " tick " + sample.tick + ": " + values + " exceeds " + limits));
    if (cans) {
      within(ball, [.03, .08, 1]);
      // A can seated directly on a platform has a second, simultaneous contact.
      within(worst, name === "platform" ? [.6, 2.3, 11] : [.2, .9, 2.5]);
    } else if (name === "rolling" || name === "open-floor") {
      within(ball, sample.tick === 12 ? [.04, .29, 8.8] : [.09, .5, 1.7]);
      // Only the near-wall trial has a second collision at the later sample.
      if (sample.tick === 12) within(worst, [.04, .12, 5.1]);
      else within(worst, name === "rolling" ? [.07, 2.3, 8.5] : [.03, .11, .7]);
    } else if (name === "staggered") {
      within(ball, [.03, .06, .26]);
      within(worst, [.1, .3, 1.2]);
    } else {
      within(ball, [.04, .12, .05]);
      // Rebuilding a live world changes the coupled solve order. The triple
      // reaches .0414 units/s at tick 20 after a cold Studio reload.
      within(worst, name === "triple" ? [.03, .045, .14] : [.06, .25, .24]);
    }
    errors.push({ tick: sample.tick, ball, worst });
  }
  return { name, firstMotion: replay.firstMotion, errors };
}
