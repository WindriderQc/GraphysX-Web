// Slime lab: the hill that lights up, what is kept of it on the device, and the sky that tells a
// round's time. No browser, no headset.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as field from "../src/slime-lab/field.ts";
import { HILL, HILL_VERSION, Hill, MUSHROOM, hidesMarmot, hillLayout, hillSite, hillZones } from "../src/slime-lab/hill.ts";
import { Night, nightStages } from "../src/slime-lab/night.ts";
import { MarmotRound } from "../src/slime-lab/round.ts";
import { SKY, Sky, moonDirection } from "../src/slime-lab/sky.ts";

const { BURROWS, TARGETS, GONG, WALL, groundHeight } = field;
const STEP = 1 / 72;
const near = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not within ${tolerance} of ${expected}`);

test("a touch lights the hill around its burrow, in the colour received, and it stays", () => {
  const hill = new Hill(BURROWS.length);
  assert.equal(hill.capacity, HILL.paths * HILL.steps);
  assert.deepEqual([hill.count(), hill.room, hill.share()], [0, BURROWS.length * hill.capacity, 0], "a dark hill");

  assert.deepEqual(hill.touch(2, 1), [{ burrow: 2, unit: 0, color: 1, elder: false }], "one light for a marmot, of the slime's colour");
  assert.deepEqual(hill.touch(2, 0), [{ burrow: 2, unit: 1, color: 0, elder: false }], "the next one comes on beside it");
  assert.deepEqual(hill.touch(5, 0), [{ burrow: 5, unit: 0, color: 0, elder: false }], "each burrow has its own lights");
  assert.deepEqual([hill.count(2), hill.count(5), hill.count(0), hill.count()], [2, 1, 0, 3]);
  assert.deepEqual(hill.lit[2], [{ color: 1, elder: false }, { color: 0, elder: false }], "what was lit first keeps its colour");
  assert.deepEqual([hill.colors(2), hill.colors(5), hill.colors(0)], [[1, 1], [1], []], "by burrow, by colour");

  // Nothing that does not exist lights anything.
  for (const [burrow, color] of [[-1, 0], [7, 0], [2, -1], [2, 1.5], [2, 10], [2, NaN], [2, "1"]]) {
    assert.deepEqual(hill.touch(burrow, color), [], `burrow ${burrow}, colour ${color}`);
  }
  assert.equal(hill.count(), 3);
});

test("the golden marmot's light is worth more, and shows", () => {
  const hill = new Hill(BURROWS.length);
  const came = hill.touch(3, 1, true);
  assert.equal(HILL.elder, 3, "three lights for the Doyenne against one");
  assert.deepEqual(came, [0, 1, 2].map((unit) => ({ burrow: 3, unit, color: 1, elder: true })), "all three of the colour she received, marked as hers");
  hill.touch(3, 0);
  assert.deepEqual(hill.lit[3].map((light) => light.elder), [true, true, true, false]);
  assert.deepEqual(hill.colors(3), [1, 3]);
});

test("a burrow fully lit takes no more, and nothing is ever taken away", () => {
  const hill = new Hill(2);
  for (let touch = 0; touch < hill.capacity - 1; touch++) assert.equal(hill.touch(0, touch % 2).length, 1);
  const before = hill.lit[0].map((light) => light.color);
  // One place left: the golden marmot's three lights fill it and stop there.
  assert.deepEqual(hill.touch(0, 1, true).map((light) => light.unit), [hill.capacity - 1]);
  assert.deepEqual(hill.touch(0, 0), [], "full");
  assert.deepEqual(hill.touch(0, 0, true), []);
  assert.deepEqual(hill.lit[0].slice(0, -1).map((light) => light.color), before, "later touches changed none of the earlier lights");
  assert.deepEqual([hill.count(0), hill.share([0]), hill.share([1]), hill.share()], [hill.capacity, 1, 0, 0.5]);
  assert.equal(hill.touch(1, 0).length, 1, "the burrow beside it still has room");
});

test("the hill lights zone by zone: its foot, its side, its ridge", () => {
  const zones = hillZones(BURROWS);
  assert.deepEqual(zones, [[0, 1, 2], [3, 4], [5, 6]]);
  // The zones are the rows the night's rounds open, one more each round.
  const stages = nightStages(BURROWS);
  zones.forEach((zone, index) => {
    assert.ok(zone.every((burrow) => stages[index].open.includes(burrow)), `round ${index + 1} opens zone ${index}`);
    if (index > 0) assert.ok(zone.every((burrow) => !stages[index - 1].open.includes(burrow)), `and the round before it does not`);
  });

  // A seeded night where every marmot is hit the moment it can be: each round lights what it opens.
  const hill = new Hill(BURROWS.length);
  const round = new MarmotRound(BURROWS);
  const night = new Night(stages);
  const shares = [];
  for (let stage = 0; stage < stages.length; stage++) {
    round.start(7 + stage, night.strike());
    while (round.phase === "countdown" || round.phase === "playing") {
      round.update(STEP);
      round.marmots.forEach((marmot, burrow) => {
        if (round.hit(burrow) > 0) hill.touch(burrow, burrow % 2, marmot.golden);
      });
    }
    night.finish(round);
    shares.push(zones.map((zone) => hill.share(zone)));
  }
  assert.ok(shares[0][0] > 0 && shares[0][1] === 0 && shares[0][2] === 0, `the first round lights the foot only: ${shares[0]}`);
  assert.ok(shares[1][1] > 0 && shares[1][2] === 0, `the second reaches the side: ${shares[1]}`);
  assert.ok(shares[2][2] > 0, `the third reaches the ridge: ${shares[2]}`);
  for (let zone = 0; zone < 3; zone++) assert.ok(shares[2][zone] >= shares[1][zone] && shares[1][zone] >= shares[0][zone], "no zone ever loses light");
  // One night, even this perfect one, does not light the whole hill, and the foot is ahead of the ridge.
  assert.ok(hill.share() < 1 && shares[2][0] > shares[2][2], `a night leaves the top of the hill to the next ones: ${shares[2]}`);
});

test("the hill is written to the device and read back as it was", () => {
  const hill = new Hill(BURROWS.length);
  hill.touch(0, 0);
  hill.touch(0, 1);
  hill.touch(0, 1, true);
  hill.touch(6, 4);
  const text = hill.write();
  assert.deepEqual(JSON.parse(text), { v: HILL_VERSION, lit: ["01bbb", "", "", "", "", "", "4"] }, "a version, and one string a burrow");
  const back = Hill.read(text, BURROWS.length);
  assert.deepEqual(back.lit, hill.lit);
  assert.equal(back.write(), text, "and written again the same");
  // It goes on from there: the next light is the next one, not the first.
  assert.deepEqual(back.touch(0, 0).map((light) => light.unit), [5]);
});

test("whatever the device holds, a hill comes back that can be played", () => {
  const dark = (text, label) => {
    const hill = Hill.read(text, BURROWS.length);
    assert.deepEqual([hill.lit.length, hill.count(), hill.capacity], [BURROWS.length, 0, HILL.paths * HILL.steps], label);
    assert.equal(hill.touch(1, 0).length, 1, `${label}: and it lights`);
  };
  // Nothing stored.
  dark(null, "nothing stored");
  dark(undefined, "no storage at all");
  dark("", "an empty value");
  // An older or a newer format, or no version at all.
  dark(JSON.stringify({ v: 0, lit: ["000"] }), "an older version");
  dark(JSON.stringify({ v: HILL_VERSION + 1, lit: ["000"] }), "a version from the future");
  dark(JSON.stringify({ lit: ["000"] }), "no version");
  dark(JSON.stringify({ v: String(HILL_VERSION), lit: ["000"] }), "a version that is not a number");
  // Not a hill.
  dark("{\"v\":1,\"lit\":[\"01", "cut short");
  dark("salut", "not JSON");
  dark("null", "null");
  dark("42", "a number");
  dark("[]", "a list");
  dark(JSON.stringify({ v: HILL_VERSION }), "no lights");
  dark(JSON.stringify({ v: HILL_VERSION, lit: "0101" }), "lights that are not a list");
  dark(JSON.stringify({ v: HILL_VERSION, lit: [null, 12, {}, ["0"], true] }), "burrows that are not strings");

  // Damaged: every light that can still be read is kept, in its order.
  const worn = Hill.read(JSON.stringify({ v: HILL_VERSION, lit: ["0x1 b?Z", 7, "11", "9", "4e"] }), BURROWS.length, HILL, 5);
  assert.deepEqual(worn.lit[0], [{ color: 0, elder: false }, { color: 1, elder: false }, { color: 1, elder: true }], "signs that mean nothing are passed over");
  assert.deepEqual(worn.lit[1], [], "a burrow that is not a string is dark");
  assert.deepEqual(worn.lit[2].length, 2);
  assert.deepEqual(worn.lit[3], [], "a colour the palette does not have is left out");
  assert.deepEqual(worn.lit[4], [{ color: 4, elder: false }, { color: 4, elder: true }]);
  assert.deepEqual([worn.lit[5], worn.lit[6]], [[], []], "burrows missing from the list are dark");

  // More than a burrow holds, and more burrows than the hill has.
  const crowded = Hill.read(JSON.stringify({ v: HILL_VERSION, lit: ["0".repeat(500), "1", "1", "1", "1", "1", "1", "1", "1"] }), BURROWS.length);
  assert.deepEqual([crowded.count(0), crowded.lit.length, crowded.count()], [crowded.capacity, BURROWS.length, crowded.capacity + 6]);
  assert.deepEqual(crowded.touch(0, 0), [], "a burrow read full is full");
});

test("every light has its place on the hill, the same at every visit", () => {
  const site = hillSite(field);
  const layout = hillLayout(site);
  assert.deepEqual(layout.map((spots) => spots.length), BURROWS.map(() => HILL.paths * HILL.steps), "a place for every light of every burrow");
  assert.deepEqual(hillLayout(hillSite(field)), layout, "the same hill every time");
  assert.notDeepEqual(hillLayout(site, HILL, 1)[0][0], layout[0][0], "another seed is another hill");

  const all = layout.flatMap((spots, burrow) => spots.map((spot, unit) => ({ ...spot, burrow, unit })));
  for (const spot of all) {
    const label = `burrow ${spot.burrow}, light ${spot.unit}`;
    // Light spreads outward: the first lights of a burrow are the first step of each gallery.
    assert.deepEqual([spot.path, spot.step], [spot.unit % HILL.paths, Math.floor(spot.unit / HILL.paths)], label);
    const stretch = Math.hypot(spot.x - spot.from[0], spot.z - spot.from[1]);
    assert.ok(stretch > 0.2, `${label} has a stretch of gallery of its own: ${stretch} m`);
    const before = spot.step > 0 ? layout[spot.burrow][spot.unit - HILL.paths] : null;
    if (before) {
      assert.deepEqual(spot.from, [before.x, before.z], `${label} goes on from the light before it on its gallery`);
      near(spot.reach, before.reach + stretch, 1e-9, `${label}: metres of gallery from the burrow`);
    } else {
      const burrow = BURROWS[spot.burrow];
      near(Math.hypot(spot.from[0] - burrow.x, spot.from[1] - burrow.z), 0.37, 1e-9, `${label} leaves its burrow's mound`);
      near(spot.reach, stretch, 1e-9, label);
    }
    // On the hill, not in the clearing where the player stands, and of a size to be seen from there.
    assert.ok(spot.z < -1.6 && spot.z > -9.6 && Math.abs(spot.x) < 7.2, `${label} is on the hill: ${spot.x}, ${spot.z}`);
    const away = Math.hypot(spot.x, spot.z);
    assert.ok(spot.size > 0.03 && spot.size < 0.2 && spot.size / away > 0.01 && spot.size / away < 0.028, `${label}: a cap of ${spot.size} m at ${away} m`);
    // Clear of what stands there.
    for (const burrow of BURROWS) assert.ok(Math.hypot(spot.x - burrow.x, spot.z - burrow.z) > 0.5, `${label} is off every burrow's mound`);
    for (const post of [...TARGETS, GONG]) assert.ok(Math.hypot(spot.x - post.x, spot.z - post.z) > 0.4, `${label} leaves room for a disc to go down`);
    const slabbed = Math.abs(spot.x - WALL.x) < WALL.width / 2 + 0.18 && spot.z < WALL.z + 0.18 && spot.z > WALL.z - 0.6;
    assert.ok(!slabbed, `${label} is not under the slab`);
    const hidden = spot.z < WALL.z && Math.abs(spot.x) < (WALL.width / 2) * (spot.z / WALL.z) - 0.05;
    assert.ok(!hidden, `${label} is not behind the slab, where nobody would see it`);
  }
  // No two mushrooms stand in each other.
  let closest = Infinity;
  for (let one = 0; one < all.length; one++) {
    for (let other = one + 1; other < all.length; other++) {
      const gap = Math.hypot(all[one].x - all[other].x, all[one].z - all[other].z) - (all[one].size + all[other].size) * MUSHROOM.elder;
      closest = Math.min(closest, gap);
    }
  }
  assert.ok(closest > 0, `the two closest caps, at the golden marmot's size, are ${closest} m apart`);
  // A far burrow's lights reach further and are bigger than a near one's.
  const reach = (burrow) => Math.max(...layout[burrow].map((spot) => spot.reach));
  const girth = (burrow) => layout[burrow].reduce((sum, spot) => sum + spot.size, 0) / layout[burrow].length;
  assert.ok(reach(5) > reach(0) * 1.4 && girth(5) > girth(0) * 1.6, "bigger and wider up the hill");
});

test("no mushroom ever stands between the player and a marmot", () => {
  const site = hillSite(field);
  const layout = hillLayout(site);
  // The check itself: a mushroom just in front of a far burrow is in the way, one beside it is not.
  const far = BURROWS[5];
  const toward = Math.hypot(far.x, far.z);
  assert.ok(hidesMarmot(site, far.x * (1 - 0.7 / toward), far.z * (1 - 0.7 / toward), 0.1), "70 cm in front of a far burrow hides it");
  assert.ok(!hidesMarmot(site, far.x - 1.2, far.z, 0.1), "beside it does not");
  for (const spots of layout) for (const spot of spots) assert.ok(!hidesMarmot(site, spot.x, spot.z, spot.size));

  // Said again from scratch, for eyes from a child's to a tall adult's: the straight line from the
  // eye to five places of each marmot stays clear of every mushroom, taken at its biggest.
  const clearance = (eye, aim, spot) => {
    const big = spot.size * MUSHROOM.elder;
    const tall = (MUSHROOM.stem + MUSHROOM.cap) * big;
    const ball = [spot.x, groundHeight(spot.x, spot.z) + tall / 2, spot.z];
    const along = aim.map((value, axis) => value - eye[axis]);
    const share = Math.min(1, Math.max(0, along.reduce((sum, value, axis) => sum + value * (ball[axis] - eye[axis]), 0) / along.reduce((sum, value) => sum + value * value, 0)));
    return Math.hypot(...along.map((value, axis) => eye[axis] + value * share - ball[axis])) - Math.max(tall / 2, big);
  };
  let tightest = Infinity;
  for (let height = 1.25; height <= 1.851; height += 0.1) {
    for (const burrow of BURROWS) {
      const foot = groundHeight(burrow.x, burrow.z);
      const away = Math.hypot(burrow.x, burrow.z);
      const side = [(-burrow.z / away) * field.MARMOT.radius, (burrow.x / away) * field.MARMOT.radius];
      const aims = [
        [burrow.x, foot + field.MARMOT.rise, burrow.z],
        [burrow.x + side[0], foot + field.MARMOT.rise, burrow.z + side[1]],
        [burrow.x - side[0], foot + field.MARMOT.rise, burrow.z - side[1]],
        [burrow.x, foot + 0.03, burrow.z],
        [burrow.x, foot + 0.62, burrow.z],
      ];
      for (const aim of aims) for (const spots of layout) for (const spot of spots) tightest = Math.min(tightest, clearance([0, height, 0], aim, spot));
    }
  }
  assert.ok(tightest > 0, `the nearest a mushroom comes to a line of sight: ${tightest} m`);
});

test("the moon crosses the sky from the left ridge to the right one, above the banner", () => {
  const degrees = (direction) => ({ turn: (Math.atan2(direction[0], -direction[2]) * 180) / Math.PI, rise: (Math.asin(direction[1]) * 180) / Math.PI });
  for (const clock of [-SKY.under, 0, 0.25, 0.5, 0.75, 1, 1 + SKY.under]) near(Math.hypot(...moonDirection(clock)), 1, 1e-12, `a unit vector at ${clock}`);
  const rising = degrees(moonDirection(0));
  const top = degrees(moonDirection(0.5));
  const setting = degrees(moonDirection(1));
  near(rising.turn, SKY.from, 1e-9, "it rises on the left");
  near(setting.turn, SKY.to, 1e-9, "and sets on the right");
  near(top.turn, 0, 1e-9, "straight ahead at half time");
  assert.deepEqual([rising.rise, setting.rise].map((rise) => Math.round(rise * 1e6) / 1e6), [SKY.low, SKY.low], "just above the ridges at both ends");
  near(top.rise, SKY.high, 1e-9, "highest in the middle");
  // Always to the right of where it was: the way reads as a clock hand.
  for (let clock = 0.05; clock <= 1.0001; clock += 0.05) assert.ok(moonDirection(clock)[0] > moonDirection(clock - 0.05)[0], `further right at ${clock}`);
  // Out of sight past either end: under the horizon.
  assert.ok(moonDirection(-SKY.under)[1] < 0 && moonDirection(1 + SKY.under)[1] < 0, "behind the ridges before it rises and after it sets");

  // The banner floats above the slab (main.ts): the moon's lower edge passes over its top edge,
  // seen by a child (eyes at 1.25 m) as by a tall adult. The moon's disc is 2.3 degrees in radius
  // (skyMaterial), the banner 2.6 m by 0.65 m.
  const frame = field.wallFrame();
  const banner = frame.centre.map((value, axis) => value + frame.up[axis] * (WALL.height / 2 + 0.5));
  for (const eye of [1.25, 1.6, 1.85]) {
    const edge = (Math.atan2(1.3, -banner[2]) * 180) / Math.PI;
    const roof = (Math.atan2(banner[1] + 0.33 - eye, -banner[2]) * 180) / Math.PI;
    for (let clock = 0; clock <= 1; clock += 0.01) {
      const moon = degrees(moonDirection(clock));
      if (Math.abs(moon.turn) < edge - 2.3) assert.ok(moon.rise - 2.3 > roof, `eyes at ${eye} m: the moon at ${clock} clears the banner (${moon.rise - 2.3} against ${roof})`);
    }
  }
});

test("the moon is the round's clock: it waits, crosses with the round, sets, and comes back", () => {
  const sky = new Sky();
  const round = new MarmotRound(BURROWS);
  const night = new Night(nightStages(BURROWS, 10));
  const tick = () => {
    const events = round.update(STEP);
    if (events.some((event) => event.type === "end")) night.finish(round);
    sky.update(STEP, night.phase, round);
  };
  const during = (phase) => {
    const seen = [];
    while (round.phase === phase) {
      tick();
      seen.push(sky.clock);
    }
    return seen;
  };
  // Before the night: it waits where it rises, and what is lit pulses gently.
  for (let frame = 0; frame < 72 * 3; frame++) tick();
  assert.deepEqual([sky.clock, sky.dawn, sky.pulse], [0, 0, SKY.pulse[1]]);

  for (let stage = 0; stage < 3; stage++) {
    round.start(7 + stage, night.strike());
    during("countdown");
    assert.equal(sky.clock, 0, `round ${stage + 1}: the moon is where it rises when the round begins`);
    // It goes with the round, never back, and is on the right ridge when the time is up.
    const crossing = during("playing");
    crossing.pop();
    crossing.forEach((clock, frame) => assert.ok(frame === 0 || clock > crossing[frame - 1], "the moon only goes forward"));
    near(crossing[Math.floor(crossing.length / 2)], 0.5, 0.01, "halfway at half time");
    assert.ok(crossing.at(-1) > 0.99, `it has crossed when the round ends: ${crossing.at(-1)}`);
    assert.ok(sky.pulse < 0.02, `and the lights were steady while it was played: ${sky.pulse}`);
    if (stage < 2) {
      assert.equal(night.phase, "pause");
      // It sets, out of sight, and is back where it rises well before a countdown could end.
      let hidden = 0;
      let frames = 0;
      for (; sky.clock !== 0; frames++) {
        tick();
        if (sky.clock > 1 || sky.clock < 0) hidden++;
        assert.ok(frames < 72 * 3, "the moon comes back");
      }
      assert.ok(hidden > 72 && frames < 72 * 2.5, `it went round behind the ridges in ${frames / 72} s`);
      for (let frame = 0; frame < 72 * 4; frame++) tick();
      assert.equal(sky.clock, 0, "and waits there for the gong");
      near(sky.pulse, SKY.pulse[1], 0.02, "between two rounds what is lit pulses gently");
      assert.equal(sky.dawn, 0);
    }
  }
  // The dawn: the moon goes down and stays down, the sky warms, everything pulses.
  assert.equal(night.phase, "dawn");
  for (let frame = 0; frame < 72 * 2; frame++) tick();
  assert.equal(sky.clock, 1 + SKY.under, "the moon has set");
  assert.ok(sky.dawn > 0.2 && sky.dawn < 0.5, `the sky is warming: ${sky.dawn}`);
  for (let frame = 0; frame < 72 * 6; frame++) tick();
  assert.deepEqual([sky.clock, sky.dawn], [1 + SKY.under, 1], "and it is dawn for as long as the gong is left alone");
  near(sky.pulse, SKY.pulse[2], 0.01, "everything that is lit pulses");
  assert.ok(SKY.pulse[0] < SKY.pulse[1] && SKY.pulse[1] < SKY.pulse[2]);

  // Another night: the sky cools during the countdown and the moon is back in time.
  round.start(11, night.strike());
  during("countdown");
  assert.deepEqual([sky.clock, sky.dawn], [0, 0], "night again, the moon where it rises");
});

test("a night that ends in a pause sends the moon back down where it waited", () => {
  const sky = new Sky();
  const resting = { phase: "idle", progress: 0 };
  sky.update(STEP, "pause", resting);
  assert.equal(sky.clock, 0);
  for (let frame = 0; frame < 72 * 2; frame++) sky.update(STEP, "dawn", resting);
  assert.equal(sky.clock, -SKY.under, "down by the ridge it was on");
  assert.ok(moonDirection(sky.clock)[1] < 0);
  // And time that does not pass changes nothing.
  sky.update(0, "round", { phase: "playing", progress: 0.5 });
  assert.equal(sky.clock, -SKY.under);
});
