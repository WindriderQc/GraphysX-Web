import assert from "node:assert/strict";
import { Euler, Matrix4, Quaternion } from "three";
import { courseFromScene, summarizeCanContacts } from "./arduino-lap-replay.mjs";
import { prepareImpact } from "./arduino-impact-replay.mjs";

const WINDOWS = [
  [916, 960, 5], [1145, 1235, 8], [1431, 1510, 8], [1522, 1570, 8],
];

// Newton exposes the peak impact within its RK4 stages, including impacts
// whose last-stage force is zero. These counts do not sum those impulses.
export function nativeContactFrame(frame, target) {
  const pairs = frame.pairs.filter(p => target === undefined || target === p.can);
  const touching = pairs.filter(p => p.kind === "ball");
  const supported = p => pairs.some(q => q.can === p.can && ["platform", "floor"].includes(q.kind));
  const impact = p => p.normalImpact > 1e-8;
  return {
    tick: frame.tick,
    touchingCans: touching.map(p => p.can),
    impactCans: touching.filter(impact).map(p => p.can),
    supportedCans: touching.filter(supported).map(p => p.can),
    supportedImpactCans: touching.filter(p => supported(p) && impact(p)).map(p => p.can),
  };
}

export function summarizeNativeTrials({ version, dt, cases }) {
  return {
    version, dt,
    cases: cases.map(({ frames, ...trial }) => {
      const contacts = summarizeCanContacts(frames.map(frame => nativeContactFrame(frame)));
      const hit = frames.find(frame => frame.tick === contacts.first);
      return {
        ...trial, steps: frames.length, contacts,
        firstImpact: { ball: hit.ball, can: hit.can, pairs: hit.pairs },
      };
    }),
  };
}

export function summarizeNativeLap(frames, finishTick) {
  return {
    contacts: summarizeCanContacts(frames.map(frame => nativeContactFrame(frame))),
    finishContacts: summarizeCanContacts(frames.slice(0, finishTick).map(frame => nativeContactFrame(frame))),
    windows: WINDOWS.map(([begin, end, can]) => {
      const { ball, cans, throttle } = frames[begin - 2];
      const window = frames.slice(begin - 1, end);
      return {
        begin, end, can, seed: { ball, cans, throttle },
        contacts: summarizeCanContacts(window.map(frame => nativeContactFrame(frame, can - 1))),
        positions: window.map(frame => [frame.ball.position, frame.cans[can - 1].position]),
      };
    }),
  };
}

// Newton's cylinder axis is X; the Web cylinder's local axis is Y.
function setPose(entity, pose, origin, scale, isCan) {
  const [a, b, c, d, e, f, g, h, i] = pose.basis;
  const cols = isCan ? [-d, -e, -f, a, b, c, g, h, i] : pose.basis;
  const matrix = new Matrix4().set(
    cols[0], cols[3], cols[6], 0,
    cols[1], cols[4], cols[7], 0,
    cols[2], cols[5], cols[8], 0,
    0, 0, 0, 1,
  );
  const rotation = new Quaternion().setFromRotationMatrix(matrix).normalize();
  entity.transform.position = pose.position.map((v, index) => (v - origin[index]) * scale);
  entity.transform.rotationDegrees = new Euler().setFromQuaternion(rotation).toArray().slice(0, 3)
    .map(rad => rad * 180 / Math.PI);
  entity.physics.linearVelocity = pose.velocity.map(v => v * scale);
  entity.physics.angularVelocity = pose.omega;
  return entity;
}

export function prepareCoupledTrial(document, trial) {
  const setup = prepareImpact(document, { ...trial, initial: [trial.initial.position], samples: [] }, true);
  const can = setup.scene.entities.find(e => e.id === setup.ids[1]);
  setPose(can, trial.initial, setup.origin, setup.scale, true);
  if (trial.held) {
    const { arrowId, ...steering } = courseFromScene(document).ball.steering;
    assert.ok(arrowId);
    setup.scene.entities.find(e => e.id === setup.ids[0]).steering = steering;
  }
  return setup;
}

export function prepareCoupledWindow(document, window) {
  const { scene, ball, floor, walls, scale, toSource } = courseFromScene(structuredClone(document));
  const origin = toSource([0, 0, 0]);
  const { arrowId, ...steering } = ball.steering;
  assert.ok(arrowId);
  const player = setPose({ ...ball, steering }, window.seed.ball, origin, scale, false);
  const cans = scene.entities.filter(e => /^arduino-coke-\d+$/.test(e.id))
    .sort((a, b) => Number(a.id.split("-").at(-1)) - Number(b.id.split("-").at(-1)))
    .map((entity, index) => setPose(entity, window.seed.cans[index], origin, scale, true));
  const runway = scene.entities.find(e => e.id === "arduino-runway");
  const blocks = walls.slice().sort((a, b) => a.transform.position[2] - b.transform.position[2] ||
    a.transform.position[0] - b.transform.position[0]);
  // Start from the source state with freshly allocated bodies in source order.
  // The transforms and velocities are measured; the warm-start cache is not
  // portable between engines.
  scene.entities = [...blocks, floor, runway, player, ...cans].reverse();
  scene.environment = { ground: { visible: false }, physics: scene.environment.physics };
  delete scene.rules;
  return { scene, ids: [player.id, cans[window.can - 1].id], origin, scale };
}

function errorRms(errors) {
  return Math.sqrt(errors.reduce((sum, value) => sum + value ** 2, 0) / errors.length);
}

export async function replayCoupledWindow(window, setup, picks, step) {
  const [id, targetId] = setup.ids;
  const source = position => position.map((v, axis) => v / setup.scale + setup.origin[axis]);
  const distance = (a, b) => Math.hypot(...a.map((v, axis) => v - b[axis]));
  let position = window.seed.ball.position, thrust = 2 * window.seed.throttle;
  const frames = [], ballErrors = [], canErrors = [];
  for (let tick = window.begin; tick <= window.end; tick++) {
    const [x, z, held] = picks[tick - 1];
    const headingDegrees = (Math.atan2(x - position[0], -(z - position[2])) * 180 / Math.PI + 360) % 360;
    thrust = Math.max(0, Math.min(1, thrust + (held ? .1 : -.1)));
    const frame = await step({ id, canIds: [targetId], targetId, headingDegrees, thrust });
    frames.push({ tick, ...frame });
    position = source(frame.position);
    const [expectedBall, expectedCan] = window.positions[tick - window.begin];
    ballErrors.push(distance(position, expectedBall));
    canErrors.push(distance(source(frame.targetPosition), expectedCan));
  }
  return { ...summarizeCanContacts(frames), ballRms: errorRms(ballErrors), canRms: errorRms(canErrors) };
}

export function checkCoupledWindow(window, result) {
  const label = "can " + window.can + " ticks " + window.begin + "-" + window.end;
  assert.ok(Math.abs(result.first - window.contacts.first) <= 1, label);
  assert.ok(Math.abs(result.contact - window.contacts.contact) <= 8, label);
  // Distinguish a shorter/longer ball contact from losing the support
  // during that contact. The native active-joint flag and Rapier's solver
  // manifold can also disagree for a tick during separation.
  const unsupported = result.contact - result.supported;
  const nativeUnsupported = window.contacts.contact - window.contacts.supported;
  assert.ok(Math.abs(unsupported - nativeUnsupported) <= 6, label + " loss of support");
  assert.ok(Math.abs(result.supportedImpact - window.contacts.supportedImpact) <= 10, label + " loaded support");
  assert.ok(result.ballRms < .15 && result.canRms < .21, label + " " + JSON.stringify(result));
}
