// Slime et Marmottes: where the seven moon stones stand. No browser, no headset: whether a stone
// can really be read and hit with a bare hand at that distance is for the headset to say.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BURROWS, FORK, GONG, POTS, POT_RADIUS, STONES, TARGETS, TARGET_RADIUS, WALL, benchHeight, groundHeight, sphereEntry, stoneFrame, wallFrame } from "../src/slime-lab/field.ts";
import { SEASON } from "../src/slime-lab/season.ts";

const stones = Array.from({ length: STONES.count }, (_, index) => stoneFrame(index));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (from, axis, distance) => from.map((value, index) => value + axis[index] * distance);
/** A short player, a middle one, a tall one: eyes in the headset, standing where the game puts them. */
const EYES = [[0, 1.25, 0], [0, 1.6, 0], [0, 1.85, 0]];
/** The desktop camera and the height main.ts gives its bench. */
const DESK = { eye: [0, 1.66, 0.75], bench: 0.98 };
/** Across the face of a stone, from the player's side: its right. The stones lean on the slab and face the way it does. */
const across = () => [1, 0, 0];
/** The middle of a stone's face, its top, its foot and both of its sides, `share` of the way to the rim. */
const outline = (stone, share = 0.9) => {
  const reach = STONES.radius * share;
  return [stone.centre, along(stone.centre, stone.up, reach), along(stone.centre, stone.up, -reach), along(stone.centre, across(stone), reach), along(stone.centre, across(stone), -reach)];
};

test("there is a stone for each night of the season, in a row from left to right at the foot of the slab", () => {
  assert.equal(STONES.count, SEASON.nights);
  stones.forEach((stone, index) => {
    if (index) assert.ok(stone.centre[0] > stones[index - 1].centre[0], `stone ${index} is to the right of the one before`);
    // The slab, with its darker stone a hand wider all round.
    assert.ok(Math.abs(stone.centre[0]) + STONES.radius < WALL.width / 2 + 0.15, `stone ${index} stands under the slab`);
    assert.ok(Math.abs(stone.centre[0] + stones[STONES.count - 1 - index].centre[0]) < 1e-9, "the row is centred on the slab");
  });
  assert.ok(Math.abs(stones[3].centre[0] - WALL.x) < 1e-9, "the fourth night is the middle one");
});

test("stones do not touch each other, and each is at least as big to the eye as the far disc", () => {
  assert.ok(STONES.gap > STONES.radius * 2 + 0.03, "a gap of dark ground between two stones");
  const far = TARGETS[TARGETS.length - 1];
  const disc = TARGET_RADIUS / Math.hypot(far.x, groundHeight(far.x, far.z) + far.post - 1.6, far.z);
  for (const eye of EYES) {
    stones.forEach((stone, index) => {
      const size = STONES.radius / Math.hypot(stone.centre[0] - eye[0], stone.centre[1] - eye[1], stone.centre[2] - eye[2]);
      assert.ok(size > disc, `stone ${index} from eyes at ${eye[1]} m: ${size.toFixed(4)} rad against ${disc.toFixed(4)}`);
    });
  }
});

test("each stone stands on the ground and leans on the slab, not in it", () => {
  const wall = wallFrame();
  stones.forEach((stone, index) => {
    assert.deepEqual([stone.normal, stone.up], [wall.normal, wall.up], "it leans as the slab does");
    // The lowest point of its rim, in the middle of its thickness.
    const foot = along(along(stone.centre, stone.up, -STONES.radius), stone.normal, -STONES.thick / 2);
    const sunk = groundHeight(foot[0], foot[2]) - foot[1];
    assert.ok(sunk > 0.015 && sunk < 0.05, `the rim of stone ${index} is just under the ground: ${sunk.toFixed(3)} m`);
    // Its back, all round the rim, rests a finger in front of the slate.
    for (const point of outline(stone, 1)) {
      const back = along(point, stone.normal, -STONES.thick);
      const depth = dot(back.map((value, axis) => value - wall.centre[axis]), wall.normal);
      assert.ok(Math.abs(depth - STONES.rest) < 1e-9, `the back of stone ${index} is ${depth.toFixed(4)} m in front of the slate`);
    }
  });
});

test("each stone shows its face to the player, whatever their height", () => {
  for (const eye of [...EYES, DESK.eye]) {
    stones.forEach((stone, index) => {
      const to = eye.map((value, axis) => value - stone.centre[axis]);
      const facing = dot(to, stone.normal) / Math.hypot(...to);
      // Leaning on the slab, the stones at the ends of the row are seen a little from the side: a tenth narrower at most.
      assert.ok(facing > 0.9, `stone ${index} from eyes at ${eye.join(", ")}: ${((Math.acos(facing) * 180) / Math.PI).toFixed(1)} degrees off`);
    });
  }
});

test("a whole stone shows, for a short player, a tall one and the desktop camera", () => {
  // Outside a night the discs and the gong stand: the hill, the gong, the discs, the pots and the
  // slingshot's ball at rest are what could stand between the player and a stone.
  const under = (eye, point) => {
    for (let step = 1; step < 240; step++) {
      const on = eye.map((value, axis) => value + (point[axis] - value) * (step / 240));
      if (on[1] < groundHeight(on[0], on[2]) - 0.02) return true;
    }
    return false;
  };
  const posts = [...TARGETS, GONG].map((post) => [post.x, groundHeight(post.x, post.z) + post.post, post.z]);
  const ballFor = (bench) => [FORK.x + FORK.pouch[0], bench + FORK.rise + FORK.pouch[1], FORK.z + FORK.pouch[2]];
  const check = (eye, bench, points, label) => {
    for (const point of points) {
      assert.equal(under(eye, point), false, `${label}: behind the hill`);
      for (const post of posts) assert.equal(sphereEntry(eye, point, post, TARGET_RADIUS), null, `${label}: behind a disc or the gong`);
      for (const pot of POTS) assert.equal(sphereEntry(eye, point, [pot.x, bench, pot.z], POT_RADIUS), null, `${label}: behind a pot`);
      assert.equal(sphereEntry(eye, point, ballFor(bench), FORK.ball), null, `${label}: behind the slingshot's ball`);
    }
  };
  stones.forEach((stone, index) => {
    for (const eye of EYES) check(eye, benchHeight(eye[1]), outline(stone), `stone ${index} from eyes at ${eye[1]} m`);
    // The desktop camera stands further back and sees lower over the bench: the ball at rest may
    // touch the very foot of the middle stone, so its middle, its top and its sides are asked for.
    check(DESK.eye, DESK.bench, outline(stone).filter((_, part) => part !== 2), `stone ${index} from the desktop camera`);
  });
});

test("the stones leave the gong, the place that mirrors it and the burrows alone", () => {
  stones.forEach((stone, index) => {
    for (const x of [GONG.x, -GONG.x]) assert.ok(Math.hypot(stone.centre[0] - x, stone.centre[2] - GONG.z) > 1.2, `stone ${index} is near the gong or its mirror place on the left`);
    for (const post of TARGETS) assert.ok(Math.hypot(stone.centre[0] - post.x, stone.centre[2] - post.z) > 0.8, `stone ${index} is at the foot of a post`);
    // A burrow's hole and the ring of earth round it reach 0.36 m from its middle (marmots.ts): no stone stands in that.
    const foot = along(stone.centre, stone.up, -STONES.radius);
    for (const burrow of BURROWS) {
      const nearest = Math.hypot(Math.max(0, Math.abs(foot[0] - burrow.x) - STONES.radius), foot[2] - burrow.z);
      assert.ok(nearest > 0.33, `the foot of stone ${index} is ${nearest.toFixed(3)} m from a burrow`);
    }
    // The ridge is kept for the season's lanterns: the stones stay low, under the slab's middle.
    assert.ok(stone.centre[1] + STONES.radius < wallFrame().centre[1], `stone ${index} stays at the foot of the slab`);
  });
});
