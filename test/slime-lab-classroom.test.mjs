// Slime et Marmottes: where the night class stands on the hill. The lantern of knowledge, the four
// lanterns of the subjects on their line, the two mushrooms that ask the level, and the burrows its
// young marmots come out of. No browser, no
// headset: whether a mushroom can be hit with a bare hand, and whether the lantern is hit by a
// blob meant for a marmot, is for the headset to say.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BURROWS, FORK, GARLAND, GONG, LANTERN, MARMOT, POTS, POT_RADIUS, SPROUTS, STONES, TARGETS, TARGET_RADIUS, WALL, benchHeight, garlandCentre, groundHeight, sphereEntry,
  sproutCentre, stoneFrame, wallFrame,
} from "../src/slime-lab/field.ts";
import { SUBJECTS, classBurrows, sightPairs } from "../src/slime-lab/lesson.ts";

/** A short player, a middle one, a tall one: eyes in the headset, standing where the game puts them. */
const EYES = [[0, 1.25, 0], [0, 1.6, 0], [0, 1.85, 0]];
const bearing = (x, z) => (Math.atan2(x, -z) * 180) / Math.PI;
const sprouts = SPROUTS.map((spec, index) => ({ ...spec, centre: sproutCentre(index) }));

test("the lantern hangs where the gong would be in a mirror, with a face as big as a disc", () => {
  assert.deepEqual([LANTERN.x, LANTERN.z, LANTERN.post], [-GONG.x, GONG.z, GONG.post]);
  assert.equal(LANTERN.radius, TARGET_RADIUS);
  assert.ok(LANTERN.x < 0, "to the player's left: the gong is to the right");
  // Clear of everything else that stands there: the discs' posts, the burrows, the stones.
  for (const post of TARGETS) assert.ok(Math.hypot(LANTERN.x - post.x, LANTERN.z - post.z) > 1, "not at the foot of a disc");
  for (const burrow of BURROWS) assert.ok(Math.hypot(LANTERN.x - burrow.x, LANTERN.z - burrow.z) > LANTERN.radius + 0.36 + 0.15, "not over a burrow");
  for (let stone = 0; stone < STONES.count; stone++) {
    const { centre } = stoneFrame(stone);
    assert.ok(Math.hypot(LANTERN.x - centre[0], LANTERN.z - centre[2]) > 1.2, `not by stone ${stone}`);
  }
});

test("no marmot of the class stands behind the lantern, whatever the player's height", () => {
  // How far a blob meant for a marmot has to miss to land on the lantern's paper. It is little for
  // the side burrow on the left, a couple of degrees for a child: which is why it takes two slimes
  // on the lantern, one after the other, to close a lesson (school.ts), and not one.
  const lamp = [LANTERN.x, groundHeight(LANTERN.x, LANTERN.z) + LANTERN.post, LANTERN.z];
  for (const burrow of classBurrows(BURROWS)) {
    const { x, z } = BURROWS[burrow];
    const marmot = [x, groundHeight(x, z) + MARMOT.rise, z];
    for (const eye of EYES) {
      const to = (point) => point.map((value, axis) => value - eye[axis]);
      const [a, b] = [to(lamp), to(marmot)];
      const apart = (Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b))) * 180) / Math.PI;
      const wide = (Math.atan(LANTERN.radius / Math.hypot(...a)) * 180) / Math.PI;
      assert.ok(apart - wide > 1.5, `burrow ${burrow} from eyes at ${eye[1]} m: ${(apart - wide).toFixed(1)} degrees clear of the lantern`);
    }
  }
});

test("two mushrooms ask the level: a small one and a big one, between the lantern and the slab", () => {
  assert.equal(SPROUTS.length, 2);
  const [small, big] = sprouts;
  assert.ok(big.cap > small.cap * 1.4 && big.tall > small.tall * 1.4, "the big one is plainly bigger");
  for (const [index, sprout] of sprouts.entries()) {
    assert.ok(sprout.ball >= sprout.cap, `the ball a blob has to meet is at least as wide as cap ${index}`);
    assert.ok(Math.abs(sprout.centre[1] - (groundHeight(sprout.x, sprout.z) + sprout.tall - sprout.cap / 2)) < 1e-9, "the ball is the cap's");
    // On the lantern's side of the hill, between it and the middle, and no farther than it is.
    assert.ok(sprout.x < 0 && sprout.x > LANTERN.x && Math.hypot(sprout.x, sprout.z) < Math.hypot(LANTERN.x, LANTERN.z), `mushroom ${index} is by the lantern`);
    assert.ok(Math.abs(bearing(sprout.x, sprout.z)) < Math.abs(bearing(LANTERN.x, LANTERN.z)), `mushroom ${index} asks for less of a turn of the head than the lantern: ${bearing(sprout.x, sprout.z).toFixed(1)} degrees`);
  }
  // Two balls that do not touch: a blob cannot answer both.
  assert.ok(Math.hypot(small.x - big.x, small.z - big.z) > small.ball + big.ball, "the two do not touch");
  // As one reads them: 5 6 7, then 8 9 10.
  assert.ok(small.x < big.x, "the small one is on the left of the big one");
  // The big one stands farther: it still looks the bigger of the two.
  assert.ok(big.cap / Math.hypot(big.x, big.z) > (small.cap / Math.hypot(small.x, small.z)) * 1.3, "the big one looks bigger from where the player stands");
});

test("the mushrooms stand on free ground", () => {
  for (const [index, sprout] of sprouts.entries()) {
    // A burrow's hole and the ring of earth round it reach 0.36 m from its middle (marmots.ts).
    for (const burrow of BURROWS) assert.ok(Math.hypot(sprout.x - burrow.x, sprout.z - burrow.z) > 0.36 + sprout.cap + 0.1, `mushroom ${index} is on a burrow`);
    assert.ok(Math.hypot(sprout.x - LANTERN.x, sprout.z - LANTERN.z) > LANTERN.radius + sprout.cap, `mushroom ${index} is under the lantern`);
    for (const post of TARGETS) assert.ok(Math.hypot(sprout.x - post.x, sprout.z - post.z) > 0.8, `mushroom ${index} is at the foot of a disc`);
    assert.ok(sprout.z > WALL.z + 0.8, `mushroom ${index} is in front of the slab and its stones`);
    // Out of reach of a hand in a pot, and of the pouch when it is drawn.
    for (const pot of POTS) assert.ok(Math.hypot(sprout.x - pot.x, sprout.z - pot.z) > 0.9, `mushroom ${index} is by a pot`);
  }
});

test("neither mushroom is hidden by the pots or the slingshot, for a short player and a tall one", () => {
  for (const eye of EYES) {
    const bench = benchHeight(eye[1]);
    /** What stands on the bench, as balls: the slingshot's slime at rest, the two knobs of its fork, the two pots. */
    const inTheWay = [
      { centre: [FORK.x + FORK.pouch[0], bench + FORK.rise + FORK.pouch[1], FORK.z + FORK.pouch[2]], radius: FORK.ball },
      ...[-1, 1].map((side) => ({ centre: [FORK.x + side * FORK.halfWidth, bench + FORK.rise, FORK.z], radius: 0.04 })),
      ...POTS.map((pot) => ({ centre: [pot.x, bench - 0.06, pot.z], radius: POT_RADIUS + 0.05 })),
    ];
    for (const [index, sprout] of sprouts.entries()) {
      // The middle of its cap and its top, where what it stands for is written.
      for (const point of [sprout.centre, [sprout.x, groundHeight(sprout.x, sprout.z) + sprout.tall + 0.13, sprout.z]]) {
        for (const thing of inTheWay) {
          assert.equal(sphereEntry(eye, point, thing.centre, thing.radius), null, `mushroom ${index} from eyes at ${eye[1]} m is behind something on the bench`);
        }
      }
    }
  }
});

test("the class sits at the near and the side burrows, and never holds two placards in one line of sight", () => {
  const open = classBurrows(BURROWS);
  assert.deepEqual(open, [0, 1, 2, 3, 4]);
  for (const burrow of open) {
    const reach = Math.hypot(BURROWS[burrow].x, BURROWS[burrow].z);
    assert.ok(reach > 2.6 && reach < 5, `burrow ${burrow} is ${reach.toFixed(2)} m away: where a placard can be read`);
  }
  assert.deepEqual(sightPairs(BURROWS, open), [[0, 3], [2, 4]]);
});

/** The four lanterns of the subjects: the middle of each, and the top of its wooden cap (classroom.ts). */
const lanterns = GARLAND.xs.map((_, index) => garlandCentre(index));
const CAP_TOP = GARLAND.radius + 0.06;
const degrees = (radius, away) => (2 * Math.atan(radius / away) * 180) / Math.PI;

test("four lanterns hang on a line in front of the slab, one a subject, in the order one reads them", () => {
  assert.equal(GARLAND.xs.length, SUBJECTS.length, "one lantern a subject");
  GARLAND.xs.forEach((x, index) => {
    assert.ok(Math.abs(x + GARLAND.xs[GARLAND.xs.length - 1 - index]) < 1e-12, "the line is the same on both sides of the middle");
    if (index) assert.ok(x - GARLAND.xs[index - 1] > 2 * GARLAND.radius + 0.18, `lanterns ${index - 1} and ${index} swing without touching`);
    assert.ok(Math.abs(x) + GARLAND.radius < WALL.width / 2 - 0.05, `lantern ${index} hangs in front of the slab: slime that misses it paints the slate`);
  });
  assert.ok(GARLAND.z > WALL.z + 0.2 && GARLAND.z < WALL.z + 0.5, "a step in front of the slab");
  for (const [index, centre] of lanterns.entries()) {
    assert.deepEqual([centre[0], centre[2]], [GARLAND.xs[index], GARLAND.z]);
    // A paper face about as big in the eye as a near disc's, from where the player stands.
    const away = Math.hypot(centre[0], centre[2]);
    const disc = degrees(TARGET_RADIUS, Math.hypot(TARGETS[0].x, TARGETS[0].z));
    assert.ok(degrees(GARLAND.radius, away) > disc * 0.9, `lantern ${index}: ${degrees(GARLAND.radius, away).toFixed(1)} degrees across, a near disc ${disc.toFixed(1)}`);
    assert.ok(away < Math.hypot(BURROWS[3].x, BURROWS[3].z), "nearer than a side burrow: what a child already hits");
    // The moon stones stand at the foot of the slab, a hand behind the line: the paper hangs above them.
    for (let stone = 0; stone < STONES.count; stone++) {
      const behind = stoneFrame(stone).centre;
      assert.ok(centre[2] - behind[2] > 0.15 && centre[1] - GARLAND.radius > behind[1] + STONES.radius + 0.1, `lantern ${index} is in front of stone ${stone} and its paper above it`);
    }
  }
});

test("the line's two poles stand on free ground, clear of the slab, its stones and the burrows", () => {
  for (const x of [-GARLAND.poles, GARLAND.poles]) {
    assert.ok(Math.abs(x) > WALL.width / 2 + 0.2, "beside the slab, not in front of it");
    assert.ok(Math.abs(x) > Math.abs(stoneFrame(0).centre[0]) + STONES.radius + 0.15, "beside the row of stones");
    // A burrow's hole and the ring of earth round it reach 0.36 m from its middle (marmots.ts).
    for (const burrow of BURROWS) assert.ok(Math.hypot(x - burrow.x, GARLAND.z - burrow.z) > 0.36 + 0.06, "not in a burrow's ring");
    for (const post of TARGETS) assert.ok(Math.hypot(x - post.x, GARLAND.z - post.z) > 0.5, "not at the foot of a disc");
    for (const thing of [GONG, LANTERN]) assert.ok(Math.hypot(x - thing.x, GARLAND.z - thing.z) > 1, "far from the gong and from the lantern of knowledge");
  }
  // The mushrooms that ask the level next come out nearer the player: neither under the line nor in its way.
  for (const sprout of SPROUTS) assert.ok(sprout.z > GARLAND.z + 0.6);
});

test("each of the four lanterns shows whole over the bench, under the two lines of the slab, for a short player and a tall one", () => {
  const wall = wallFrame();
  // The slab's writing starts a twentieth from its top, and the class's two lines take 241 of its 955 pixels (writing.ts, school.ts).
  const written = WALL.height * (1 - 0.05 - 241 / 955);
  for (const eye of EYES) {
    const bench = benchHeight(eye[1]);
    const inTheWay = [
      { centre: [FORK.x + FORK.pouch[0], bench + FORK.rise + FORK.pouch[1], FORK.z + FORK.pouch[2]], radius: FORK.ball },
      ...[-1, 1].map((side) => ({ centre: [FORK.x + side * FORK.halfWidth, bench + FORK.rise, FORK.z], radius: 0.04 })),
      ...POTS.map((pot) => ({ centre: [pot.x, bench - 0.06, pot.z], radius: POT_RADIUS + 0.05 })),
    ];
    for (const [index, centre] of lanterns.entries()) {
      const rim = [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]].map(([across, up]) => [centre[0] + across * GARLAND.radius, centre[1] + up * GARLAND.radius, centre[2]]);
      for (const point of rim) {
        for (const thing of inTheWay) assert.equal(sphereEntry(eye, point, thing.centre, thing.radius), null, `lantern ${index} from eyes at ${eye[1]} m is behind something on the bench`);
      }
      // Where the top of its cap falls on the slab, seen from these eyes: under what is written there.
      const top = [centre[0], centre[1] + CAP_TOP, centre[2]];
      const ray = top.map((value, axis) => value - eye[axis]);
      const reach = wall.normal.reduce((sum, value, axis) => sum + value * (wall.centre[axis] - eye[axis]), 0) / wall.normal.reduce((sum, value, axis) => sum + value * ray[axis], 0);
      const high = wall.up.reduce((sum, value, axis) => sum + value * (eye[axis] + ray[axis] * reach - wall.centre[axis]), 0) + WALL.height / 2;
      assert.ok(reach > 1 && high < written - 0.03, `lantern ${index} from eyes at ${eye[1]} m reaches ${high.toFixed(2)} m up the slab, its lines end at ${written.toFixed(2)} m`);
      // And no moon stone is behind its paper: a night can still be chosen while the lanterns hang.
      for (let stone = 0; stone < STONES.count; stone++) {
        const { centre: middle } = stoneFrame(stone);
        for (const [across, up] of [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const point = [middle[0] + across * STONES.radius, middle[1] + up * STONES.radius, middle[2]];
          assert.equal(sphereEntry(eye, point, centre, GARLAND.radius + 0.03), null, `stone ${stone} from eyes at ${eye[1]} m is behind lantern ${index}`);
        }
      }
    }
  }
});
