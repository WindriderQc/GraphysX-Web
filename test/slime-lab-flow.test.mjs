// Slime lab: what gravity does to slime that has landed. The formulas the shaders repeat, with no
// browser and no headset: what flows, how far, how often, and that nothing runs off its surface.
import assert from "node:assert/strict";
import { test } from "node:test";
import { TARGET_RADIUS, WALL, wallFrame } from "../src/slime-lab/field.ts";
import {
  FLOW, FLOW_LEVELS, SPLAT_BODY, bodyEdgeBelow, bodyField, bodySlide, describeFlow, flowFollow, flowRun, flowSag, flowSide, flowSteep, roomOnDisc, splatGrow,
} from "../src/slime-lab/flow.ts";

const [NONE, LIGHT, MARKED] = FLOW_LEVELS;
const LEVELS = [LIGHT, MARKED];
/** The kinds of shaders.ts: on the ground, on the slab, on a disc. */
const GROUND = 1;
const SLAB = 2;
const DISC = 3;
/** Seeds as the page draws them: anywhere from 0 to 10. */
const SEEDS = Array.from({ length: 1000 }, (_, index) => index * 0.01 + 0.0037);
/** Metres in one field unit for a hand-thrown blob's splat: a body of 15 cm. */
const HAND = 0.25;
const near = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not within ${tolerance} of ${expected}`);

test("the page offers none, light and marked, and none is no flow at all", () => {
  assert.equal(FLOW_LEVELS.length, 3);
  assert.equal(NONE, null);
  assert.deepEqual([LIGHT.runs, MARKED.runs], [1, 2]);
  for (const key of ["sag", "chance", "often"]) assert.ok(LIGHT[key] < MARKED[key], `marked has more ${key}`);
  const wall = { centre: [0, 1, -3], up: [0, 1, 0], half: 1 };
  const piece = { matrix: [0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 1, 0, 0, 1.5, -3, 1], seed: 3.3, born: 0, kind: SLAB, clip: [0, 0, 0] };
  assert.deepEqual(describeFlow(NONE, piece, 60, wall), { steep: 0, unit: 0.5 * splatGrow(60) * 0.5, fall: [0, 0, 0], sag: 0, runs: [] });
});

test("only the slab and the discs flow, never the ground", () => {
  const slab = wallFrame().normal[1];
  assert.ok(slab > 0.1 && slab < 0.2, `the slab leans back a little: ${slab}`);
  assert.equal(flowSteep(SLAB, slab), 1);
  // A disc that has been hit swings up to 0.6 rad: its slime must not stop flowing meanwhile.
  assert.equal(flowSteep(DISC, Math.sin(0.6)), 1);
  assert.equal(flowSteep(DISC, -Math.sin(0.6)), 1);
  assert.equal(flowSteep(SLAB, 0.8), 0);
  assert.ok(flowSteep(SLAB, 0.7) > 0 && flowSteep(SLAB, 0.7) < 1, "it fades between the two slopes");
  for (const up of [1, 0.9, 0.5, 0.1]) assert.equal(flowSteep(GROUND, up), 0, `ground with its normal ${up} up`);
  for (const level of LEVELS) {
    for (const seed of SEEDS.slice(0, 200)) {
      assert.equal(flowSag(level, seed, 60, 0).now, 0);
      assert.equal(flowRun(level, 0, seed, 60, 0, 9, HAND).size, 0);
    }
  }
});

test("the body slides a few centimetres, slowly, and never back", () => {
  for (const level of LEVELS) {
    let most = 0;
    let least = Infinity;
    for (const seed of SEEDS) {
      let before = 0;
      for (let age = 0; age <= 90; age += 0.5) {
        const { now, end } = flowSag(level, seed, age, 1);
        assert.ok(now >= before - 1e-12 && now <= end, `seed ${seed} at ${age} s: ${before} then ${now} of ${end}`);
        if (age <= FLOW.sagAfter) assert.equal(now, 0, "it has not started while the splat is still settling");
        before = now;
      }
      const { end } = flowSag(level, seed, 0, 1);
      near(before, end, end * 0.001, "after a minute and a half it is where it will stay");
      most = Math.max(most, end);
      least = Math.min(least, end);
    }
    assert.ok(most <= level.sag && most > level.sag * 0.99, `the most any splat slides is the level's: ${most}`);
    near(least, level.sag * FLOW.sagLeast, level.sag * 0.01, "the least");
  }
  // On a hand-thrown blob's splat: at most 2.5 cm when light, 5 cm when marked.
  near(LIGHT.sag * HAND, 0.025, 1e-9, "light");
  near(MARKED.sag * HAND, 0.05, 1e-9, "marked");
  // Half of it is done in about seven seconds: slow enough to be missed, not to be waited for.
  const { now, end } = flowSag(MARKED, 1, 7, 1);
  assert.ok(now > end * 0.45 && now < end * 0.6, `${now} of ${end} after 7 s`);
});

test("a run waits, swells, lets go, slows down and stays", () => {
  for (const level of LEVELS) {
    for (let index = 0; index < level.runs; index++) {
      for (const seed of SEEDS) {
        let before = { length: 0, size: 0 };
        let started = null;
        for (let age = 0; age <= 120; age += 0.25) {
          const run = flowRun(level, index, seed, age, 1, 9, HAND);
          assert.ok(run.length >= before.length - 1e-12 && run.size >= before.size - 1e-12, `seed ${seed} at ${age} s: it never climbs back or shrinks`);
          if (run.size > 0 && started === null) started = age;
          before = run;
        }
        if (started === null) continue;
        assert.ok(started > level.wait[0] && started <= level.wait[0] + level.wait[1] + 0.25, `it starts within the level's wait: ${started}`);
        // Two seconds in, it is a bump under the body: not yet out of it.
        const early = flowRun(level, index, seed, started + 2, 1, 9, HAND);
        assert.ok(early.length < FLOW.out && early.size > 0, "it swells before it lets go");
        // Far later, it has run what the level allows and no further.
        const reach = before.length - FLOW.out;
        assert.ok(reach > level.reach[0] * 0.97 && reach <= level.reach[0] + level.reach[1], `seed ${seed}: it ran ${reach}`);
        assert.ok(before.size >= level.bead[0] && before.size <= level.bead[0] + level.bead[1]);
        const late = flowRun(level, index, seed, 110, 1, 9, HAND).length;
        assert.ok(before.length - late < 0.002, "and has all but stopped");
      }
    }
  }
});

test("now and then, not every splat", () => {
  const share = (level, index) => SEEDS.filter((seed) => flowRun(level, index, seed, 200, 1, 9, HAND).size > 0).length / SEEDS.length;
  near(share(LIGHT, 0), LIGHT.chance, 0.03, "light: share of splats that send a run");
  assert.equal(share(LIGHT, 1), 0, "light has one run at most");
  near(share(MARKED, 0), MARKED.chance, 0.03, "marked, first run");
  near(share(MARKED, 1), MARKED.chance, 0.03, "marked, second run");
  const neither = SEEDS.filter((seed) => [0, 1].every((index) => flowRun(MARKED, index, seed, 200, 1, 9, HAND).size === 0)).length / SEEDS.length;
  assert.ok(neither > 0.01 && neither < 0.1, `even when marked a few splats send nothing: ${neither}`);
  // Two runs of one splat do not leave from the same place.
  const apart = SEEDS.map((seed) => Math.abs(flowSide(seed, 0) - flowSide(seed, 1)));
  assert.ok(apart.filter((gap) => gap < 0.05).length / SEEDS.length < 0.2, "they are mostly a drop's width apart or more");
  for (const seed of SEEDS) assert.ok(Math.abs(flowSide(seed, 0)) <= 0.35, "a run leaves from under the body");
});

test("a run never reaches the edge of what the splat is on, nor the end of its quad", () => {
  for (const level of LEVELS) {
    for (let index = 0; index < level.runs; index++) {
      for (const seed of SEEDS) {
        const sag = flowSag(level, seed, 300, 1).end;
        for (const room of [0.2, 0.5, 0.7, 0.9, 1.2, 1.6, 2.5, 9]) {
          for (const age of [5, 20, 60, 300]) {
            const run = flowRun(level, index, seed, age, 1, room, HAND);
            if (run.size === 0) continue;
            const lowest = FLOW.root + sag + run.length + run.size;
            assert.ok(lowest <= room - FLOW.margin + 1e-9, `seed ${seed}, room ${room}: the drop's lowest point is at ${lowest}`);
            assert.ok(lowest <= FLOW.limit + 1e-9, `seed ${seed}: ${lowest} is past what the quad can draw`);
          }
        }
        // With no room for a drop under the body, there is no run at all.
        assert.equal(flowRun(level, index, seed, 300, 1, FLOW.root + FLOW.out, HAND).size, 0);
      }
    }
  }
  // The quad ends at 2 field units, and the splat has grown by 5 % when it is old.
  assert.ok(FLOW.limit < 2 / splatGrow(300), "the limit is inside the quad");
});

test("on a disc the room is what is left of it straight down", () => {
  const down = [0, -1];
  near(roomOnDisc([0, 0], down, [0, 0], TARGET_RADIUS), TARGET_RADIUS, 1e-12, "from the middle");
  near(roomOnDisc([0, 0.1], down, [0, 0], TARGET_RADIUS), TARGET_RADIUS + 0.1, 1e-12, "from above the middle");
  near(roomOnDisc([0.18, 0], down, [0, 0], TARGET_RADIUS), 0.24, 1e-12, "off to the side the rim is nearer");
  assert.equal(roomOnDisc([0.31, 0], down, [0, 0], TARGET_RADIUS), 0, "none from beside the disc");
  // The disc's centre is given from the splat's middle, along whatever way the quad was turned.
  const tilted = [Math.SQRT1_2, -Math.SQRT1_2];
  near(roomOnDisc([0, 0], tilted, [0.1, -0.1], TARGET_RADIUS), TARGET_RADIUS + Math.hypot(0.1, 0.1), 1e-12, "along a turned quad");
});

test("a later drop comes down a thread now and then, whole, and never jumps", () => {
  for (const level of LEVELS) {
    assert.deepEqual(flowFollow(level, 4.2, 0, 0.3), { share: 0, swell: 0 }, "none before the thread has settled");
    let sent = 0;
    let turns = 0;
    for (const key of SEEDS.slice(0, 120)) {
      const period = level.again[0] + level.again[1] * ((key * 5.57) % 1);
      for (const metres of [0.08, 0.66]) {
        let before = flowFollow(level, key, 1e-6, metres);
        assert.ok(before.swell < 1e-6, "it starts from nothing");
        let fullest = 0;
        for (let later = 1 / 72; later < period * 6; later += 1 / 72) {
          const drop = flowFollow(level, key, later, metres);
          assert.ok(drop.share >= 0 && drop.share <= 1 && drop.swell >= 0 && drop.swell <= 1);
          // Frame to frame, at the headset's rate: no pop in or out, and no leap along the thread.
          assert.ok(Math.abs(drop.swell - before.swell) < 0.03, `key ${key}, ${metres} m, ${later} s: swell ${before.swell} then ${drop.swell}`);
          if (drop.swell > 0.01 && before.swell > 0.01) assert.ok(drop.share >= before.share && drop.share - before.share < 0.02, "it only goes down, steadily");
          fullest = Math.max(fullest, drop.swell);
          before = drop;
        }
        if (metres > 0.5) continue;
        assert.ok(fullest === 0 || fullest > 0.9, `a drop that is sent shows fully: ${fullest}`);
      }
      for (let turn = 0; turn < 40; turn++) {
        turns++;
        if (flowFollow(level, key, (turn + 0.3) * period, 0.2).share > 0) sent++;
      }
    }
    near(sent / turns, level.often, 0.04, "share of the moments that send a drop");
  }
});

test("worked out for a splat on the slab: straight down the slab, whatever way its quad is turned", () => {
  const frame = wallFrame();
  const wall = { centre: frame.centre, up: frame.up, half: WALL.height / 2 };
  const across = [1, 0, 0];
  const at = (rise) => frame.centre.map((value, axis) => value + frame.up[axis] * rise + frame.normal[axis] * 0.006);
  /** A quad lying on the slab, its x axis turned by `angle` from the slab's own, 1.3 times as long as wide. */
  const piece = (rise, angle, seed) => {
    const x = across.map((value, axis) => value * Math.cos(angle) + frame.up[axis] * Math.sin(angle));
    const y = across.map((value, axis) => -value * Math.sin(angle) + frame.up[axis] * Math.cos(angle));
    const middle = at(rise);
    return { matrix: [...x.map((value) => value * 0.65), 0, ...y.map((value) => value * 0.5), 0, ...frame.normal, 0, ...middle, 1], seed, born: 10, kind: SLAB, clip: [0, 0, 0], middle };
  };
  let seen = 0;
  for (const seed of SEEDS.slice(0, 300)) {
    for (const angle of [0, 0.7, 2.4, -1.9]) {
      const high = piece(0.5, angle, seed);
      const flow = describeFlow(MARKED, high, 10 + 90, wall);
      assert.equal(flow.steep, 1);
      near(flow.unit, 0.25 * splatGrow(90), 1e-12, "a field unit is a quarter of the quad's width");
      for (let axis = 0; axis < 3; axis++) near(flow.fall[axis], -frame.up[axis], 1e-9, "slime falls down the slab");
      for (const run of flow.runs) {
        seen++;
        near(run.room, 0.5 + WALL.height / 2, 1e-9, "room: from the splat's middle to the foot of the slab");
        const offset = run.tip.map((value, axis) => value - high.middle[axis]);
        const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        near(dot(offset, frame.normal), 0, 1e-9, "the drop is on the slab");
        near(-dot(offset, frame.up), run.below, 1e-9, "straight below the splat by what the run says");
        assert.ok(Math.abs(dot(offset, across)) <= 0.35 * flow.unit + 1e-9, "and under its body");
        assert.ok(run.below + run.bead <= run.room - FLOW.margin * flow.unit + 1e-9, "above the foot of the slab");
        assert.ok(run.below > 0.1 && run.below < 0.5 && run.bead > 0.01 && run.bead < 0.03, `a hand's length at most, a drop a few centimetres wide: ${run.below} m, ${run.bead} m`);
      }
      // Low on the slab there is no room for a run: the body may sag into the edge, where it is cut like the rest.
      const low = describeFlow(MARKED, piece(-WALL.height / 2 + 0.1, angle, seed), 10 + 90, wall);
      assert.equal(low.runs.length, 0, "no run from a splat 10 cm above the foot of the slab");
      assert.ok(low.sag > 0);
    }
  }
  assert.ok(seen > 1200, `most splats sent a run when marked: ${seen}`);
  // The same splat on the ground, or anywhere with the flow off, does nothing.
  const ground = { ...piece(0.5, 0.7, 4.4), kind: GROUND };
  assert.deepEqual(describeFlow(MARKED, ground, 100, wall).runs, []);
  assert.equal(describeFlow(MARKED, ground, 100, wall).sag, 0);
});

test("worked out for a splat on a disc: the drop stops inside the rim", () => {
  const wall = { centre: [0, 1, -3.4], up: [0, 1, 0], half: 0.95 };
  let seen = 0;
  for (const seed of SEEDS.slice(0, 400)) {
    // A small splat high on a disc facing +z; the disc's centre is 12 cm below its middle and 5 cm to its left.
    const piece = { matrix: [0.3, 0, 0, 0, 0, 0.3, 0, 0, 0, 0, 1, 0, 2, 1.4, -2.7, 1], seed, born: 0, kind: DISC, clip: [-0.05, -0.12, TARGET_RADIUS] };
    const flow = describeFlow(MARKED, piece, 200, wall);
    for (const run of flow.runs) {
      seen++;
      const fromCentre = Math.hypot(run.tip[0] - 2 + 0.05, run.tip[1] - 1.4 + 0.12);
      assert.ok(fromCentre + run.bead <= TARGET_RADIUS - FLOW.margin * flow.unit + 1e-9, `seed ${seed}: the drop's far side is ${fromCentre + run.bead} m from the disc's centre`);
      assert.ok(run.room > 0.12 && run.room <= 0.12 + TARGET_RADIUS + 1e-9);
    }
  }
  assert.ok(seen > 300, `runs were checked: ${seen}`);
});

test("a drip comes out from under the body where the body ends, lobes counted", () => {
  // The quad of a hand-thrown blob's splat, a body of 15 cm: half a metre up the slab, a little more the way it flew.
  const body = 0.15;
  const height = body / 0.3;
  const width = height * 1.2;
  const ux = 0.5 * splatGrow(Infinity) * width;
  const uy = 0.5 * splatGrow(Infinity) * height;
  near(SPLAT_BODY * uy, body, 0.005, "the body of the field is the body the page asks for");
  let outside = 0;
  let count = 0;
  for (const seed of SEEDS.filter((_, index) => index % 20 === 0)) {
    // Which way is down in the quad's own axes: any, since a blob can come from any side.
    for (const turn of [0, 0.9, 2.2, 3.6, 5.1]) {
      const along = [Math.sin(turn), -Math.cos(turn)];
      const across = [Math.cos(turn), Math.sin(turn)];
      // Where the page starts a drip: 0.15 to 0.55 of the body down, up to 0.55 of it to either side.
      for (const drop of [0.15, 0.35, 0.55]) {
        for (const side of [-0.55, -0.25, 0, 0.25, 0.55]) {
          const from = [across[0] * side * body + along[0] * drop * body, across[1] * side * body + along[1] * drop * body];
          const edge = bodyEdgeBelow(seed, from, along, width, height);
          const field = (metres) => bodyField((from[0] + along[0] * metres) / ux, (from[1] + along[1] * metres) / uy, seed);
          count++;
          if (field(0) <= 0) {
            outside++;
            assert.equal(edge, 0, "a start outside the body has nothing to come out from");
            continue;
          }
          near(field(edge), 0, 1e-3, `seed ${seed}, turn ${turn}: the edge is on the outline`);
          assert.ok(field(edge - 0.002) > 0 && field(edge + 0.002) < 0, "slime just short of it, none just past it");
          // Never further than the lobes can reach, and still inside the body all the way there.
          assert.ok(edge > 0 && edge < (SPLAT_BODY + 0.18) * Math.max(ux, uy) * 2, `a way out of ${edge} m`);
          // The edge is found to a hundredth of a millimetre: up to a millimetre short of it, slime everywhere.
          for (let metres = 0; metres < edge - 0.001; metres += 0.002) assert.ok(field(metres) > 0, "the body covers the drip all the way to its edge");
        }
      }
    }
  }
  // The corners of where drips start can fall in a hollow of the body: rare, and the drip is rounded there.
  assert.ok(outside / count < 0.03, `${outside} of ${count} starts are outside the body`);
  // Straight down from just under the middle of a round body: the radius less the start.
  near(bodyEdgeBelow(0, [0, -0.03], [0, -1], width, height), (SPLAT_BODY + 0.09 * Math.sin(-Math.PI * 1.5) + 0.06 * Math.sin(-Math.PI * 2.5) + 0.03 * Math.sin(-Math.PI * 4)) * uy - 0.03, 1e-4, "seed 0, straight down");
});

test("the way out allows for the slide of the body, and only where slime flows", () => {
  const height = 0.5;
  const unit = 0.5 * splatGrow(Infinity) * height;
  for (const seed of SEEDS.filter((_, index) => index % 50 === 0)) {
    assert.equal(bodySlide(NONE, seed, SLAB, 0), 0);
    for (const level of LEVELS) {
      assert.equal(bodySlide(level, seed, GROUND, 0.3, height), 0, "the ground does not flow, so its splats stay");
      const slide = bodySlide(level, seed, SLAB, 0.15, height);
      near(slide, flowSag(level, seed, 1e6, 1).end * unit, 1e-12, "the whole slide, in metres");
      // What the shader ends up drawing: the same piece long after it landed.
      const piece = { matrix: [height, 0, 0, 0, 0, height, 0, 0, 0, 0, 1, 0, 0, 1.5, -3, 1], seed, born: 0, kind: SLAB, clip: [0, 0, 0] };
      near(describeFlow(level, piece, 1e4, { centre: [0, 1, -3], up: [0, 1, 0], half: 1 }).sag, slide, 1e-9, "where describeFlow says the body has slid to in the end");
    }
    const light = bodySlide(LIGHT, seed, SLAB, 0.15, height);
    assert.ok(light > 0.009 && light < 0.027, `light: one to two and a half centimetres, ${light}`);
    assert.ok(bodySlide(MARKED, seed, SLAB, 0.15, height) === 2 * light, "marked slides twice as far");
  }
});
