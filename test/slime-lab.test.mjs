// Slime lab: the gesture and flight maths, and the hill. No browser, no headset.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FLING, GRIP, SLING, FlingDetector, GripThrow, HandGrip, PoseTrail, aimDirection, assistAim, clampPull, flightPoint, handOpenness, length, pouchBetween,
  slingshotLaunch,
} from "../src/slime-lab/gesture.ts";
import { BURROWS, FORK, GRAVITY, MARMOT, POTS, TARGETS, WALL, groundHeight, groundNormal, wallFrame } from "../src/slime-lab/field.ts";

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

/** An overhand arc at 72 Hz: the hand speeds up to 5 m/s over 0.2 s while its path turns down by 8 rad/s. */
function arc(detector, releases) {
  const speedAt = (t) => (t < 0.2 ? 25 * t : Math.max(0, 5 - (t - 0.2) * 33));
  const slopeAt = (t) => 0.6 - 8 * (t - 0.1);
  for (let frame = 0; frame <= 36; frame++) {
    const t = frame / 72;
    const out = detector.update([0, speedAt(t) * Math.sin(slopeAt(t)), -speedAt(t) * Math.cos(slopeAt(t))], FORWARD, t);
    if (out) releases.push({ t, out, since: detector.since });
  }
  return { speedAt, slopeAt };
}
const climb = (velocity) => Math.atan2(velocity[1], -velocity[2]);

test("a thrown blob heads where the hand was going a little before its fastest moment", () => {
  // The fastest frame is the 14th, at 0.194 s: the hand is already pointing 0.16 rad down.
  const late = [];
  arc(new FlingDetector({ ...FLING, lead: 0 }), late);
  assert.equal(late.length, 1);
  near(climb(late[0].out), -0.155, 0.01, "with no lead the blob goes down with the follow-through");

  const early = [];
  const { slopeAt } = arc(new FlingDetector({ ...FLING, lead: 0.035 }), early);
  assert.equal(early.length, 1, "still one release per swing");
  near(early[0].t, late[0].t, 1e-9, "the blob leaves the hand at the same frame");
  near(length(early[0].out), length(late[0].out), 1e-9, "as fast as the fastest moment");
  near(climb(early[0].out), slopeAt(14 / 72 - 0.035), 0.03, "heading as the hand was 35 ms earlier: upward");
  assert.ok(climb(early[0].out) > climb(late[0].out) + 0.2, "a good 12 degrees higher than before");
  near(early[0].since, early[0].t - (14 / 72 - 0.035), 1e-9, "and it says how long ago that was");
  near(late[0].since, late[0].t - 14 / 72, 1e-9);
  assert.ok(FLING.lead > 0.02 && FLING.lead < 0.08, "the default lead is a few frames, not a different gesture");
});

test("a flick shorter than the lead keeps to its own swing", () => {
  const detector = new FlingDetector({ ...FLING, lead: 0.07 });
  // Cocked backwards and up, then two frames forward, then the hand stops.
  const frames = [[0, 2, 3], [0, 2, 3], [0, 1, 3], [0, 0.8, -3], [0, 0.4, -4.5], [0, 0, -1], [0, 0, 0]];
  let out = null;
  frames.forEach((velocity, frame) => { out = detector.update(velocity, FORWARD, frame / 72) ?? out; });
  assert.ok(out, "it threw");
  near(length(out), Math.hypot(0.4, 4.5), 1e-9, "at its fastest speed");
  near(climb(out), Math.atan2(0.8, 3), 1e-9, "aimed by the first frame of the forward swing, never by the back-swing");
  assert.ok(out[2] < 0);
});

test("a trail gives back where the hand was between two frames", () => {
  const trail = new PoseTrail();
  assert.equal(trail.at(0), null);
  for (let frame = 0; frame < 10; frame++) trail.push(frame / 72, [frame * 0.01, 1 + frame * 0.02, -frame * 0.03]);
  const between = trail.at(4.5 / 72);
  near(between[0], 0.045, 1e-9, "x");
  near(between[1], 1.09, 1e-9, "y");
  near(between[2], -0.135, 1e-9, "z");
  assert.deepEqual(trail.at(-1), [0, 1, -0], "before the trail: its oldest point");
  assert.deepEqual(trail.at(5), [0.09, 1.18, -0.27], "after it: its newest");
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

/**
 * A hand from the side: the wrist at the origin, four knuckles 95 mm ahead of it, each finger three
 * bones of 45, 25 and 22 mm bending down by `bends` degrees at the knuckle and at its two joints.
 * `size` scales the whole hand.
 */
function handOf(bends, size = 1) {
  const fingers = [-0.03, -0.01, 0.01, 0.03].map((across) => {
    const knuckle = [across * size, 0, -0.095 * size];
    let tip = knuckle;
    let turned = 0;
    [0.045, 0.025, 0.022].forEach((bone, index) => {
      turned += (bends[index] * Math.PI) / 180;
      tip = [tip[0], tip[1] - Math.sin(turned) * bone * size, tip[2] - Math.cos(turned) * bone * size];
    });
    return { knuckle, tip };
  });
  return { wrist: [0, 0, 0], fingers };
}
const opennessOf = (bends, size) => {
  const hand = handOf(bends, size);
  return handOpenness(hand.wrist, hand.fingers);
};
const FIST = [80, 100, 70];
const ROUND_A_BALL = [45, 60, 40];
const RELAXED = [20, 30, 15];
const FLAT = [0, 0, 0];

test("a hand's openness tells a fist and a hand round a ball from a relaxed hand and a flat one", () => {
  const fist = opennessOf(FIST);
  const ball = opennessOf(ROUND_A_BALL);
  const relaxed = opennessOf(RELAXED);
  const flat = opennessOf(FLAT);
  assert.ok(fist < 1, `a fist tucks its fingertips back behind the knuckles: ${fist}`);
  assert.ok(ball > 1.2 && ball <= GRIP.closed, `a hand round a tennis ball is closed: ${ball}`);
  assert.ok(relaxed >= GRIP.open && relaxed < 1.9, `a hand hanging relaxed is open: ${relaxed}`);
  assert.ok(flat > 1.9 && flat < 2, `a flat hand reads nearly two palms: ${flat}`);
  // A throw lets go early in the opening: fingers half way out are already an open hand.
  const half = opennessOf([30, 45, 25]);
  assert.ok(half >= GRIP.open && half < relaxed, `a half-open hand is open: ${half}`);
  assert.ok(GRIP.open - GRIP.closed >= 0.1, "the two thresholds leave a band where the hand stays as it was");
  // A ratio of the hand's own lengths: a child's hand reads the same, wherever it is.
  near(opennessOf(ROUND_A_BALL, 0.7), ball, 1e-9, "a hand 70 % the size");
  const moved = handOf(ROUND_A_BALL);
  const shift = (point) => [point[0] + 0.3, point[1] + 1.1, point[2] - 0.4];
  near(handOpenness(shift(moved.wrist), moved.fingers.map(({ knuckle, tip }) => ({ knuckle: shift(knuckle), tip: shift(tip) }))), ball, 1e-9, "the same hand elsewhere");
  // Fingers the headset does not give are left out; with none there is nothing to say.
  const three = handOf(FIST);
  assert.ok(handOpenness(three.wrist, three.fingers.slice(1)) < 1, "three fingers are enough");
  assert.equal(handOpenness(three.wrist, []), null);
  assert.equal(handOpenness(three.wrist, [{ knuckle: three.wrist, tip: [0, 0, -0.1] }]), null, "a knuckle on the wrist measures nothing");
  // One finger out of four held out (a pointing hand) does not open a fist.
  const pointing = handOf(FIST);
  pointing.fingers[0] = handOf(FLAT).fingers[0];
  assert.ok(handOpenness(pointing.wrist, pointing.fingers) <= GRIP.closed, "a fist with one finger out is still closed");
});

test("a grip changes only when the reading holds: one bad frame neither takes nor drops a blob", () => {
  const frame = 1 / 72;
  const grip = new HandGrip();
  assert.equal(grip.closed, false, "a hand starts open");
  const fist = opennessOf(FIST);
  const flat = opennessOf(FLAT);
  assert.deepEqual([grip.update(fist, frame), grip.update(fist, frame), grip.closed], [null, null, false], "two frames are not yet a grip");
  assert.equal(grip.update(fist, frame), "closed", "the third frame, 28 ms after the first, is");
  near(grip.since, 2 * frame, 1e-9, "and it says when the hand really closed");
  assert.ok(GRIP.settle > frame && GRIP.settle < 3 * frame, "a change settles in two or three frames of the headset");
  // One frame read open in the middle of a grip changes nothing.
  assert.deepEqual([grip.update(flat, frame), grip.update(fist, frame), grip.update(fist, frame), grip.closed], [null, null, null, true]);
  // Between the two thresholds the hand stays as it was, for as long as it likes.
  const between = (GRIP.closed + GRIP.open) / 2;
  for (let index = 0; index < 20; index++) assert.equal(grip.update(between, frame), null);
  assert.equal(grip.closed, true, "half open is still holding");
  // A hand that cannot be read keeps its grip, and a change that was settling starts over.
  assert.deepEqual([grip.update(flat, frame), grip.update(flat, frame), grip.update(null, frame), grip.update(flat, frame), grip.update(flat, frame)], [null, null, null, null, null]);
  assert.equal(grip.closed, true);
  assert.equal(grip.update(flat, frame), "opened");
  near(grip.since, 2 * frame, 1e-9, "counted from the first frame of this opening, not from before the gap");
  assert.equal(grip.update(flat, frame), null, "said once");
  for (let index = 0; index < 20; index++) assert.equal(grip.update(between, frame), null);
  assert.equal(grip.closed, false, "half closed is not yet holding");
  // With no settling time the first reading decides.
  const instant = new HandGrip({ ...GRIP, settle: 0 });
  assert.deepEqual([instant.update(fist, frame), instant.since], ["closed", 0]);
});

/** The overhand arc of the fling tests, seen by a hand that holds its blob: every frame up to `last` is tracked. */
function heldArc(toss, last) {
  const speedAt = (t) => (t < 0.2 ? 25 * t : Math.max(0, 5 - (t - 0.2) * 33));
  const slopeAt = (t) => 0.6 - 8 * (t - 0.1);
  const frames = [];
  for (let frame = 0; frame <= last; frame++) {
    const t = frame / 72;
    const velocity = [0, speedAt(t) * Math.sin(slopeAt(t)), -speedAt(t) * Math.cos(slopeAt(t))];
    toss.track(velocity, FORWARD, t);
    frames.push(velocity);
  }
  return { frames, slopeAt };
}

test("a hand that opens in full swing throws its blob with the swing", () => {
  // Opened exactly at the fastest frame, the 14th: the blob has the hand's velocity at that moment.
  const exact = new GripThrow({ ...FLING, lead: 0 });
  const { frames } = heldArc(exact, 14);
  assert.deepEqual(exact.open(14 / 72), frames[14], "the velocity of the hand as it opened");
  assert.equal(exact.since, 0);
  assert.equal(exact.open(14 / 72), null, "a blob is thrown once");

  // The same swing aimed like a fling: as fast, heading where the hand was going 35 ms earlier.
  const aimed = new GripThrow({ ...FLING, lead: 0.035 });
  const { slopeAt } = heldArc(aimed, 14);
  const out = aimed.open(14 / 72);
  near(length(out), length(frames[14]), 1e-9, "as fast as the hand");
  near(climb(out), slopeAt(14 / 72 - 0.035), 0.03, "heading as the hand was 35 ms earlier");
  near(aimed.since, 0.035, 1e-9, "the blob left then, as far as its flight goes");

  // Opened early, on the way up to speed: the hand's velocity then, nothing from the frames after.
  const early = new GripThrow({ ...FLING, lead: 0 });
  heldArc(early, 14);
  assert.deepEqual(early.open(14 / 72, 4 / 72), frames[10], "the velocity of the frame the hand opened at");
  near(early.since, 4 / 72, 1e-9);
});

test("an opening the headset reads late still throws with the fastest moment of the swing", () => {
  // The fingers are read open four frames after the fastest one, and the grip takes two more to
  // settle: the hand is by then at two thirds of its speed and pointing well down.
  const late = new GripThrow({ ...FLING, lead: 0 });
  const { frames } = heldArc(late, 20);
  assert.ok(length(frames[18]) < length(frames[14]) * 0.7, "the hand has slowed a lot by the time it reads open");
  assert.deepEqual(late.open(20 / 72, 2 / 72), frames[14], "the blob leaves as fast as the swing was");
  near(late.since, 6 / 72, 1e-9, "and is put where that flight has taken it since");

  // Past the memory the swing is over: the hand has stopped, and a hand that is not moving lets nothing go.
  const over = new GripThrow({ ...FLING, lead: 0 });
  heldArc(over, 45);
  assert.ok(45 / 72 - 14 / 72 > GRIP.memory, "the fastest moment is further back than the memory");
  assert.equal(over.open(45 / 72), null, "the blob stays on the open hand");
  assert.ok(GRIP.memory >= 0.1 && GRIP.memory <= 0.3, "the memory covers a late reading, not the swing before");
});

test("a hand that opens without a swing keeps its blob, and only a forward swing is looked back to", () => {
  const track = (toss, velocities) => velocities.forEach((velocity, frame) => toss.track(velocity, FORWARD, frame / 72));
  const still = new GripThrow();
  track(still, Array(10).fill([0.05, -0.02, 0.01]));
  assert.equal(still.open(9 / 72), null, "an open hand at rest: the slime sticks");
  assert.ok(GRIP.minSpeed > 0.3 && GRIP.minSpeed < 1, "slower than a deliberate toss, faster than a hand held still");

  // A gentle underhand toss is a throw: the hand's own velocity.
  const toss = new GripThrow();
  track(toss, Array(10).fill([0, 0.5, -0.9]));
  const lob = toss.open(9 / 72);
  near(length(lob), Math.hypot(0.5, 0.9), 1e-9, "as fast as the hand");
  near(climb(lob), Math.atan2(0.5, 0.9), 1e-9, "the way it was going");

  // A back-swing that has stopped is not thrown backwards by looking back to it.
  const cocked = new GripThrow();
  track(cocked, [...Array(12).fill([0, 0.5, 4]), [0, 0.1, 0.8], [0, 0, 0.1], [0, 0, 0]]);
  assert.equal(cocked.open(14 / 72), null, "cocked and stopped: the blob stays");
  // Opened in the middle of it, the blob does go with the hand, as it was moving then.
  const backwards = new GripThrow();
  track(backwards, Array(12).fill([0, 0.5, 4]));
  assert.deepEqual(backwards.open(11 / 72), [0, 0.5, 4]);
  assert.equal(backwards.since, 0);
  // So does a blob slammed down at the player's feet.
  const slammed = new GripThrow();
  track(slammed, [...Array(8).fill([0, -3, 0]), [0, -1, 0]]);
  assert.deepEqual(slammed.open(8 / 72), [0, -1, 0], "the hand's velocity as it opened: a swing down is not looked back to");

  // A hand with no velocity yet lets nothing go.
  assert.equal(new GripThrow().open(1), null);
});

test("a hand that opened out of view throws only if it comes back in a throw", () => {
  // Behind the head, then forward and open: already swinging when it is seen again. It has no
  // velocity from before the opening, so its first one is the one.
  const overhand = new GripThrow({ ...FLING, lead: 0 });
  overhand.track([0, 1, -4], FORWARD, 2);
  assert.deepEqual(overhand.open(2, 2 / 72, true), [0, 1, -4], "back in view in full swing: thrown");
  near(overhand.since, 0, 1e-9);
  // An arm that relaxed at the player's side and comes back up at 1 m/s has thrown nothing...
  const raised = new GripThrow();
  raised.track([0, 1, -0.3], FORWARD, 2);
  assert.equal(raised.open(2, 2 / 72, true), null, "back in view at the pace of an arm coming up: the blob stays");
  // ...nor has a hand coming back fast but not forward.
  const across = new GripThrow();
  across.track([3, 0.5, 0], FORWARD, 2);
  assert.equal(across.open(2, 2 / 72, true), null, "fast, but not a throw");
  // The same two hands, had they been seen to open, would have let go: slower than a throw is enough.
  const seen = new GripThrow({ ...FLING, lead: 0 });
  seen.track([0, 1, -0.3], FORWARD, 2);
  assert.deepEqual(seen.open(2, 2 / 72), [0, 1, -0.3]);
  const swept = new GripThrow();
  swept.track([3, 0.5, 0], FORWARD, 2);
  assert.deepEqual(swept.open(2, 2 / 72), [3, 0.5, 0]);
});

test("a closed hand that outruns the cameras throws; lost at rest or on its way back it keeps its blob", () => {
  const fast = new GripThrow();
  fast.track([0, 1, -4], FORWARD, 0);
  assert.deepEqual(fast.lost(1 / 72), [0, 1, -4], "a swing seen once, fast and forward, is a throw");
  near(fast.since, 1 / 72, 1e-9);
  assert.equal(fast.lost(2 / 72), null, "only once");

  // Lost as it slows after its fastest moment: that moment is the throw.
  const slowing = new GripThrow({ ...FLING, lead: 0 });
  [[0, 1, -5], [0, 0.5, -4], [0, 0, -3]].forEach((velocity, frame) => slowing.track(velocity, FORWARD, frame / 72));
  assert.deepEqual(slowing.lost(3 / 72), [0, 1, -5]);
  near(slowing.since, 3 / 72, 1e-9);

  for (const [label, velocity] of [["at rest", [0, 0, -0.5]], ["on a back-swing", [0, 0.5, 4]], ["dropping the arm", [0, -4, 0]]]) {
    const kept = new GripThrow();
    for (let frame = 0; frame < 6; frame++) kept.track(velocity, FORWARD, frame / 72);
    assert.equal(kept.lost(6 / 72), null, `lost ${label}: still holding`);
  }
  // A fast swing that had already stopped when the hand was lost is not a throw either.
  const stopped = new GripThrow();
  [[0, 1, -5], [0, 0.5, -2], [0, 0, -0.4]].forEach((velocity, frame) => stopped.track(velocity, FORWARD, frame / 72));
  assert.equal(stopped.lost(3 / 72), null);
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

test("the big slingshot is carried by its two handles, and one hand only lobs", () => {
  const solo = pouchBetween([{ side: -1, at: [-0.14, 1.2, -0.4] }], FORK.grip);
  assert.deepEqual(solo, { centre: [-0.14 + FORK.grip, 1.2, -0.4], axis: [1, 0, 0] }, "one hand holds it by a handle, level");
  const both = pouchBetween([{ side: 1, at: [0.2, 1.1, -0.2] }, { side: -1, at: [-0.1, 1.3, -0.3] }], FORK.grip);
  assert.deepEqual(both.centre.map((value) => Math.round(value * 1000) / 1000), [0.05, 1.2, -0.25], "two hands carry it between them");
  near(length(both.axis), 1, 1e-9, "unit axis");
  assert.ok(both.axis[0] > 0 && both.axis[1] < 0 && both.axis[2] > 0, "from the left hand to the right one, whatever the order they took it in");
  assert.deepEqual(pouchBetween([{ side: -1, at: [0, 1, 0] }, { side: 1, at: [0.005, 1, 0] }], FORK.grip).axis, [1, 0, 0], "stacked hands do not spin it");
  assert.equal(pouchBetween([], FORK.grip), null);

  // What each draw can reach, from where the pouch is let go at belly height.
  const from = [0, 1.15, -0.25];
  const speedAt = (pull) => SLING.minSpeed + SLING.speedPerMetre * (pull - SLING.minPull);
  const reaches = (burrow, speed) => {
    const { x, z } = BURROWS[burrow];
    return aimDirection(from, [x, groundHeight(x, z) + MARMOT.rise, z], speed, GRAVITY) !== null;
  };
  assert.ok(SLING.minPull < SLING.soloPull && SLING.soloPull < SLING.maxPull / 2, "one hand draws less than half the way");
  BURROWS.forEach((burrow, index) => {
    assert.ok(reaches(index, speedAt(SLING.maxPull)), `two hands reach burrow ${index}`);
    if (burrow.points > 10) assert.ok(!reaches(index, speedAt(SLING.soloPull)), `one hand cannot reach burrow ${index}, worth ${burrow.points}`);
    else assert.ok(reaches(index, speedAt(SLING.soloPull)), `one hand still lobs as far as burrow ${index}`);
  });
  // The handles are on the sides of the ball: out of its slime by less than a fingertip, so two
  // hands on them hold the ball itself, and well inside the fork.
  assert.ok(FORK.grip > FORK.ball && FORK.grip <= FORK.ball + 0.02, `a handle's middle is just outside the ball: ${FORK.grip} for a ball of ${FORK.ball}`);
  assert.ok(FORK.grip * 2 < 0.2 && FORK.grip < FORK.halfWidth / 2, "closer to each other than to the fork's arms");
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
