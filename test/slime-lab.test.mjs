// Slime lab: the gesture and flight maths, and the hill. No browser, no headset.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FLING, SLING, FlingDetector, PoseTrail, aimDirection, assistAim, clampPull, flightPoint, length, slingshotLaunch,
} from "../src/slime-lab/gesture.ts";
import { FORK, GRAVITY, POTS, TARGETS, WALL, groundHeight, groundNormal, wallFrame } from "../src/slime-lab/field.ts";

const FORWARD = [0, 0, -1];
const near = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not within ${tolerance} of ${expected}`);

/** A hand moving at `velocity(t)` sampled at 72 Hz, with millimetre jitter like real tracking. */
function swing(velocityAt, seconds, jitter = 0.001) {
  const trail = new PoseTrail();
  const frames = [];
  let p = [0.2, 1.1, -0.3];
  let noise = 1;
  for (let t = 0; t <= seconds + 1e-9; t += 1 / 72) {
    const v = velocityAt(t);
    p = [p[0] + v[0] / 72, p[1] + v[1] / 72, p[2] + v[2] / 72];
    noise = -noise;
    trail.push(t, [p[0] + noise * jitter, p[1] - noise * jitter, p[2] + noise * jitter]);
    frames.push({ t, velocity: trail.velocity(t) });
  }
  return frames;
}

test("a trail measures a steady hand speed despite tracking jitter", () => {
  const frames = swing(() => [0, 1, -3], 0.4);
  const { velocity } = frames.at(-1);
  near(velocity[1], 1, 0.15, "upward speed");
  near(velocity[2], -3, 0.15, "forward speed");
  // Two frames are not a measurement: a fresh trail answers nothing rather than a guess.
  assert.equal(frames[1].velocity, null);
});

test("a trail forgets what came before a tracking loss", () => {
  const trail = new PoseTrail();
  for (let i = 0; i < 6; i++) trail.push(i / 72, [0, 1, 0]);
  trail.clear();
  trail.push(1, [2, 1, -2]);
  assert.equal(trail.velocity(1), null, "the jump across the gap must not read as speed");
});

test("a forward swing releases once, with its fastest velocity, as the hand slows", () => {
  // Speed up to 5 m/s over 0.2 s, then stop over 0.15 s.
  const speedAt = (t) => (t < 0.2 ? 25 * t : Math.max(0, 5 - (t - 0.2) * 33));
  const detector = new FlingDetector();
  const releases = [];
  for (const { t, velocity } of swing((t) => [0, speedAt(t) * 0.3, -speedAt(t)], 0.5)) {
    if (!velocity) continue;
    const out = detector.update(velocity, FORWARD);
    if (out) releases.push({ t, out });
  }
  assert.equal(releases.length, 1, "exactly one release per swing");
  assert.ok(releases[0].t > 0.2 && releases[0].t < 0.36, `released while slowing, at ${releases[0].t}`);
  assert.ok(length(releases[0].out) > 4, `kept the fast part of the swing: ${length(releases[0].out)}`);
  assert.ok(releases[0].out[2] < 0, "goes forward");
});

test("a slow carry, a back-swing and a drop of the arm keep the blob", () => {
  for (const [label, velocityAt] of [
    ["slow carry", () => [0.4, 0.1, -0.8]],
    ["back-swing", (t) => (t < 0.2 ? [0, 0.5, 4] : [0, 0, 0])],
    ["arm dropped", (t) => (t < 0.2 ? [0, -4, 0] : [0, 0, 0])],
  ]) {
    const detector = new FlingDetector();
    for (const { velocity } of swing(velocityAt, 0.45)) {
      if (velocity) assert.equal(detector.update(velocity, FORWARD), null, label);
    }
    assert.equal(detector.armed, false, `${label} never arms`);
  }
});

test("losing tracking mid-swing still throws; losing it at rest does not", () => {
  const fast = new FlingDetector();
  assert.equal(fast.update([0, 1, -4], FORWARD), null);
  assert.deepEqual(fast.update(null, FORWARD), [0, 1, -4]);
  assert.equal(fast.update(null, FORWARD), null, "only once");
  const still = new FlingDetector();
  still.update([0, 0, -0.5], FORWARD);
  assert.equal(still.update(null, FORWARD), null);
  assert.ok(FLING.armSpeed > 1 && FLING.releaseRatio < 1);
});

test("an aimed launch lands on its target, and an out-of-range one is refused", () => {
  const from = [0.3, 1.2, -0.4];
  for (const target of TARGETS) {
    const to = [target.x, groundHeight(target.x, target.z) + target.post, target.z];
    const direction = aimDirection(from, to, 11, GRAVITY);
    assert.ok(direction, "reachable at 11 m/s");
    near(length(direction), 1, 1e-9, "unit direction");
    const range = Math.hypot(to[0] - from[0], to[2] - from[2]);
    const t = range / (11 * Math.hypot(direction[0], direction[2]));
    const landed = flightPoint(from, direction.map((part) => part * 11), GRAVITY, t);
    for (let axis = 0; axis < 3; axis++) near(landed[axis], to[axis], 1e-6, `axis ${axis}`);
  }
  assert.equal(aimDirection(from, [0, 1.5, -40], 5, GRAVITY), null);
});

test("aim help bends a near miss onto the target and leaves a wide throw alone", () => {
  const from = [0, 1.3, -0.4];
  const target = [2.2, 1.6, -2.7];
  const exact = aimDirection(from, target, 8, GRAVITY);
  // Five degrees off to the side.
  const turn = (5 * Math.PI) / 180;
  const off = [exact[0] * Math.cos(turn) - exact[2] * Math.sin(turn), exact[1], exact[0] * Math.sin(turn) + exact[2] * Math.cos(turn)];
  const thrown = off.map((part) => part * 8);
  const full = assistAim(from, thrown, [target], GRAVITY, 12, 1);
  near(length(full), 8, 1e-9, "speed is kept");
  for (let axis = 0; axis < 3; axis++) near(full[axis] / 8, exact[axis], 1e-9, `strong help lands exactly, axis ${axis}`);
  const light = assistAim(from, thrown, [target], GRAVITY, 12, 0.5);
  const angle = (a, b) => Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (length(a) * length(b))));
  assert.ok(angle(light, exact) < angle(thrown, exact) && angle(light, exact) > 0, "light help goes part of the way");
  assert.deepEqual(assistAim(from, thrown, [target], GRAVITY, 3, 1), thrown, "outside the cone: untouched");
  assert.deepEqual(assistAim(from, thrown, [target], GRAVITY, 12, 0), thrown, "help off: untouched");
  assert.deepEqual(assistAim(from, [0, 0, -1], [target], GRAVITY, 40, 1), [0, 0, -1], "too weak to reach: untouched");
});

test("the slingshot fires through the fork, harder for a longer pull, never for a twitch", () => {
  const fork = [0, 1.28, -0.58];
  const rest = [fork[0] + FORK.pouch[0], fork[1] + FORK.pouch[1], fork[2] + FORK.pouch[2]];
  assert.equal(slingshotLaunch(rest, fork), null, "pinching the pouch where it hangs fires nothing");
  for (const tug of [[0, 0, 0.04], [0, -0.04, 0], [0.04, 0, 0], [0, -0.03, 0.03]]) {
    assert.equal(slingshotLaunch(rest.map((value, axis) => value + tug[axis]), fork), null, `a 4 cm twitch (${tug}) puts the pouch back`);
  }
  assert.ok(slingshotLaunch([rest[0], rest[1] - 0.03, rest[2] + 0.09], fork), "a deliberate 10 cm pull fires");
  const short = slingshotLaunch([0, 1.2, -0.4], fork);
  const long = slingshotLaunch([0, 1.1, -0.2], fork);
  assert.ok(short && long);
  assert.ok(length(long.velocity) > length(short.velocity));
  assert.ok(short.velocity[2] < 0 && short.velocity[1] > 0, "pulled back and down: shoots forward and up");
  const held = clampPull([0, 0.3, 1.5], fork, SLING.maxPull);
  near(Math.hypot(held[0] - fork[0], held[1] - fork[1], held[2] - fork[2]), SLING.maxPull, 1e-9, "the band has a limit");
  const most = slingshotLaunch(held, fork);
  near(length(most.velocity), SLING.minSpeed + SLING.speedPerMetre * (SLING.maxPull - SLING.minPull), 1e-9, "top speed");
  assert.deepEqual(clampPull([0, 1.2, -0.5], fork, SLING.maxPull), [0, 1.2, -0.5]);
});

test("the hill is flat under the player, rises away, and everything stands on it within reach", () => {
  for (const [x, z] of [[0, 0], [0.5, -0.8], [-0.6, 0.9], [0, -1.4]]) near(groundHeight(x, z), 0, 1e-9, `flat at ${x},${z}`);
  assert.ok(groundHeight(0, -4) > 0.4 && groundHeight(0, -8) > groundHeight(0, -4));
  const normal = groundNormal(0, -6);
  near(Math.hypot(...normal), 1, 1e-9, "unit normal");
  assert.ok(normal[1] > 0.8 && normal[2] > 0.1, "the slope faces the player");
  assert.ok(groundHeight(0, -60) < 2 && groundHeight(40, -60) < 3, "the far hill stays under the sky");
  for (const pot of POTS) assert.ok(Math.hypot(pot.x, pot.z) < 0.6, "a pot is within arm's reach");
  const frame = wallFrame();
  near(frame.centre[1] - (frame.up[1] * WALL.height) / 2, groundHeight(WALL.x, WALL.z), 1e-9, "the slab stands on the hill");
  assert.ok(frame.normal[2] > 0.9 && frame.normal[1] > 0, "it faces the player, leaning back");
  // Every target can be hit by a gentle slingshot pull.
  const fork = [0, 1.28, -0.58];
  const gentle = SLING.minSpeed + SLING.speedPerMetre * (0.4 - SLING.minPull);
  for (const target of TARGETS) {
    assert.ok(aimDirection(fork, [target.x, groundHeight(target.x, target.z) + target.post, target.z], gentle, GRAVITY), "in range");
  }
});
