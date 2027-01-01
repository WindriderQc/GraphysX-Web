// Slime lab: the marmot round, and where the burrows are on the hill. No browser, no headset.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BURROWS, FORK, GONG, MARMOT, POTS, TARGETS, WALL, benchHeight, groundHeight, sphereEntry, wallFrame } from "../src/slime-lab/field.ts";
import { MarmotRound, ROUND } from "../src/slime-lab/round.ts";

const STEP = 1 / 72;
/** Run a round for `seconds` at the headset's frame rate; `each` sees the events of every frame. */
function run(round, seconds, each = () => {}) {
  for (let frame = 0; frame < Math.round(seconds / STEP); frame++) each(round.update(STEP), frame * STEP);
}
/** A round that has just started being played. */
function playing(seed, tuning = ROUND) {
  const round = new MarmotRound(BURROWS, tuning);
  round.start(seed);
  run(round, tuning.countdown + STEP);
  assert.equal(round.phase, "playing");
  return round;
}

test("a round counts down, lasts its length, shows the result, then waits for the gong again", () => {
  const round = new MarmotRound(BURROWS);
  assert.equal(round.phase, "idle");
  assert.deepEqual(round.update(1), [], "nothing happens until it is started");
  assert.equal(round.start(3), true);
  assert.equal(round.start(3), false, "a second strike during the countdown changes nothing");
  const beats = [];
  run(round, ROUND.countdown + STEP, (events) => beats.push(...events.map((event) => (event.type === "count" ? event.left : event.type))));
  assert.deepEqual(beats, [3, 2, 1, "go"]);
  assert.equal(round.start(3), false, "nor during the round");

  const seen = [];
  run(round, ROUND.seconds + STEP, (events) => seen.push(...events));
  assert.equal(round.phase, "results");
  assert.deepEqual(seen.filter((event) => event.type === "end"), [{ type: "end", score: 0 }]);
  assert.deepEqual(seen.filter((event) => event.type === "hurry").map((event) => event.left), [5, 4, 3, 2, 1], "the last five seconds are counted");
  assert.ok(round.escaped > 10, `untouched marmots all escaped: ${round.escaped}`);

  run(round, 1);
  assert.equal(round.out, 0, "everybody is back underground soon after the end");
  run(round, ROUND.results);
  assert.equal(round.phase, "idle");
});

test("the result can be cut short by a new strike", () => {
  const round = playing(5, { ...ROUND, seconds: 10 });
  run(round, 10 + STEP);
  assert.equal(round.phase, "results");
  assert.equal(round.start(6), true);
  assert.equal(round.phase, "countdown");
  assert.equal(round.escaped + round.hits + round.score, 0, "a new round starts from nothing");
});

test("the same seed replays the same marmots", () => {
  const story = (seed) => {
    const round = playing(seed);
    const pops = [];
    run(round, ROUND.seconds, (events, at) => {
      for (const event of events) if (event.type === "pop") pops.push([Math.round(at * 72), event.burrow, event.golden]);
    });
    return pops;
  };
  assert.deepEqual(story(7), story(7));
  assert.notDeepEqual(story(7), story(8));
});

test("one marmot at a time at first, three at most at the end, never the same burrow twice in a row", () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const round = playing(seed);
    const most = [0, 0, 0];
    let last = -1;
    let pops = 0;
    run(round, ROUND.seconds, (events) => {
      const share = round.progress;
      const part = share < ROUND.crowd[0] ? 0 : share < ROUND.crowd[1] ? 1 : 2;
      most[part] = Math.max(most[part], round.out);
      for (const event of events) {
        if (event.type !== "pop") continue;
        assert.notEqual(event.burrow, last, "a marmot never comes straight back out of the same burrow");
        last = event.burrow;
        pops++;
      }
    });
    // A marmot already on its way down when the share changes can still be out: one more at most.
    assert.deepEqual(most, [1, 2, 3], `seed ${seed}: out together in each part of the round`);
    assert.ok(pops >= 24 && pops <= 60, `seed ${seed}: a round sends a playable number of marmots: ${pops}`);
  }
});

test("a marmot can be hit once it is half out, once, for its burrow's points", () => {
  const round = playing(11);
  let burrow = -1;
  for (let frame = 0; frame < 72 * 3 && burrow < 0; frame++) burrow = round.update(STEP).find((event) => event.type === "pop")?.burrow ?? -1;
  assert.ok(burrow >= 0, "a marmot came out in the first three seconds");
  assert.equal(round.marmots[burrow].golden, false, "no golden marmot this early in a round");
  assert.equal(round.hittable(burrow), false, "not while only its ears show");
  assert.equal(round.hit(burrow), 0);
  run(round, ROUND.rise * 0.4);
  assert.equal(round.hittable(burrow), false, "still less than half out");
  run(round, ROUND.rise * 0.2);
  assert.equal(round.hittable(burrow), true);
  for (let other = 0; other < BURROWS.length; other++) if (other !== burrow) assert.equal(round.hit(other), 0, "an empty burrow scores nothing");
  assert.equal(round.hit(burrow), BURROWS[burrow].points);
  assert.equal(round.hit(burrow), 0, "a second blob on the same marmot scores nothing");
  assert.deepEqual([round.score, round.hits, round.marmots[burrow].phase], [BURROWS[burrow].points, 1, "stunned"]);
  const before = round.escaped;
  run(round, ROUND.stun + ROUND.sink + 0.1);
  assert.equal(round.marmots[burrow].phase, "hidden", "it drops back after a dizzy moment");
  assert.equal(round.escaped, before, "and a hit marmot is not an escape");
});

test("a golden marmot is worth fifty wherever it comes out, and stays a shorter time", () => {
  let golden = null;
  for (let seed = 1; seed <= 20 && !golden; seed++) {
    const round = playing(seed);
    run(round, ROUND.seconds - 1, (events) => {
      const pop = events.find((event) => event.type === "pop" && event.golden);
      if (pop && !golden) golden = { round, burrow: pop.burrow, stay: round.marmots[pop.burrow].timer, share: round.progress };
      if (golden?.round === round && round.hittable(golden.burrow) && !golden.points) golden.points = round.hit(golden.burrow);
    });
  }
  assert.ok(golden, "twenty rounds show at least one golden marmot");
  assert.equal(golden.points, ROUND.goldenPoints);
  const normal = ROUND.dwell[0] + (ROUND.dwell[1] - ROUND.dwell[0]) * golden.share;
  assert.ok(golden.stay < normal * ROUND.goldenDwell * 1.16, `it stays ${golden.stay.toFixed(2)} s where a plain one stays about ${normal.toFixed(2)} s`);
});

test("hitting everything scores, and nothing scores once the time is up", () => {
  const round = playing(21);
  let sent = 0;
  run(round, ROUND.seconds - 0.5, (events) => {
    sent += events.filter((event) => event.type === "pop").length;
    for (let burrow = 0; burrow < BURROWS.length; burrow++) round.hit(burrow);
  });
  assert.ok(round.hits >= sent - 1 && round.hits <= sent, `every marmot sent was hit: ${round.hits} of ${sent}`);
  assert.equal(round.escaped, 0);
  assert.ok(round.score >= round.hits * 10 && round.score <= round.hits * ROUND.goldenPoints);
  run(round, 0.5 + STEP);
  assert.equal(round.phase, "results");
  const final = round.score;
  for (let burrow = 0; burrow < BURROWS.length; burrow++) assert.equal(round.hit(burrow), 0, "too late");
  assert.equal(round.score, final);
});

test("a marmot takes longer to leave at the start of a round than at its end", () => {
  const stays = (from, to) => {
    const found = [];
    for (const seed of [1, 2, 3]) {
      const round = playing(seed);
      run(round, ROUND.seconds - 1, (events) => {
        for (const event of events) {
          if (event.type === "pop" && !event.golden && round.progress >= from && round.progress < to) found.push(round.marmots[event.burrow].timer);
        }
      });
    }
    return found.reduce((sum, value) => sum + value, 0) / found.length;
  };
  const early = stays(0, 0.2);
  const late = stays(0.8, 1);
  assert.ok(early > 2.5 && late < 2.1 && late > 1.3, `out for ${early.toFixed(2)} s early, ${late.toFixed(2)} s late`);
});

test("a round can open only some of the burrows, for that round alone", () => {
  const round = new MarmotRound(BURROWS);
  assert.deepEqual(round.open, [0, 1, 2, 3, 4, 5, 6], "every burrow is open until a round says otherwise");
  // Out of order, twice, and with burrows that are not on the hill: the hill's own order is kept.
  assert.equal(round.start(7, { open: [2, 0, 1, 1, 9, -1] }), true);
  assert.deepEqual(round.open, [0, 1, 2]);
  run(round, ROUND.countdown + STEP);
  const used = new Set();
  let last = -1;
  run(round, ROUND.seconds - 1, (events) => {
    for (const event of events) {
      if (event.type !== "pop") continue;
      used.add(event.burrow);
      assert.notEqual(event.burrow, last, "still never twice running from the same burrow");
      last = event.burrow;
    }
    for (const closed of [3, 4, 5, 6]) {
      assert.equal(round.marmots[closed].phase, "hidden", `burrow ${closed} is closed`);
      assert.equal(round.hit(closed), 0);
    }
  });
  assert.deepEqual([...used].sort(), [0, 1, 2], "marmots came out of each open burrow and of no other");
  assert.ok(round.escaped > 10, `three burrows are enough for a full round: ${round.escaped} marmots`);

  run(round, 1 + STEP);
  assert.equal(round.start(7), true);
  assert.deepEqual(round.open, [0, 1, 2, 3, 4, 5, 6], "the next round opens every burrow again");
});

test("a single open burrow keeps sending marmots, and none open sends nobody", () => {
  const alone = new MarmotRound(BURROWS);
  alone.start(3, { open: [4], tuning: { seconds: 20 } });
  const pops = [];
  run(alone, ROUND.countdown + 20, (events) => pops.push(...events.filter((event) => event.type === "pop").map((event) => event.burrow)));
  assert.ok(pops.length >= 4 && pops.every((burrow) => burrow === 4), `one burrow, used again and again: ${pops}`);

  const nobody = new MarmotRound(BURROWS);
  nobody.start(3, { open: [], tuning: { seconds: 10 } });
  let sent = 0;
  run(nobody, ROUND.countdown + 10 + STEP, (events) => { sent += events.filter((event) => event.type === "pop").length; });
  assert.deepEqual([sent, nobody.phase, nobody.escaped], [0, "results", 0]);
});

test("a round takes its own length, crowd, stay and golden share, and gives them back", () => {
  const calm = { seconds: 20, most: 2, crowd: [0.5, 1], dwell: [3.4, 2.6], goldenChance: 0 };
  const round = new MarmotRound(BURROWS);
  round.start(5, { tuning: calm });
  assert.deepEqual([round.tuning.seconds, round.tuning.most, round.tuning.stun], [20, 2, ROUND.stun], "what the setup names changes, the rest stays");
  run(round, ROUND.countdown + STEP);
  assert.equal(round.phase, "playing");
  const most = [0, 0];
  const stays = [];
  let golden = 0;
  let ended = -1;
  run(round, 20 + STEP, (events, at) => {
    if (round.phase === "playing") most[round.progress < 0.5 ? 0 : 1] = Math.max(most[round.progress < 0.5 ? 0 : 1], round.out);
    for (const event of events) {
      if (event.type === "end") ended = at;
      if (event.type !== "pop") continue;
      golden += Number(event.golden);
      stays.push(round.marmots[event.burrow].timer);
    }
  });
  assert.ok(ended > 19.9 && ended < 20.1, `it lasted its own twenty seconds: ${ended.toFixed(2)}`);
  assert.deepEqual(most, [1, 2], "one marmot for the first half, then two, never three");
  assert.equal(golden, 0, "no golden marmot when the round wants none");
  const mean = stays.reduce((sum, stay) => sum + stay, 0) / stays.length;
  assert.ok(mean > 2.5 && Math.min(...stays) > 2.6 * 0.85 - 1e-9, `marmots stay longer: ${mean.toFixed(2)} s on average`);

  // The other way round: a round where every marmot after the first seconds is golden.
  run(round, 1);
  round.start(5, { tuning: { goldenChance: 1 } });
  run(round, ROUND.countdown + STEP);
  const late = [];
  run(round, ROUND.seconds - 1, (events) => {
    for (const event of events) if (event.type === "pop" && round.progress > 0.1) late.push(event.golden);
  });
  assert.ok(late.length > 10 && late.every(Boolean), "every marmot is golden when the round says so");

  run(round, 2);
  round.start(5);
  assert.equal(round.tuning, ROUND, "a round without a setup plays with the first settings again");
});

test("a blob meets a ball where its path enters it", () => {
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);
  near(sphereEntry([0, 0, 2], [0, 0, -2], [0, 0, 0], 1), 0.25);
  near(sphereEntry([0, 0.6, 2], [0, 0.6, -2], [0, 0, 0], 1), (2 - 0.8) / 4);
  assert.equal(sphereEntry([0, 1.01, 2], [0, 1.01, -2], [0, 0, 0], 1), null, "passing just over it");
  assert.equal(sphereEntry([0, 0, 2], [0, 0, 1.5], [0, 0, 0], 1), null, "stopping short of it this frame");
  assert.equal(sphereEntry([0, 0, 1.5], [0, 0, 2], [0, 0, 0], 1), null, "flying away from it");
  assert.equal(sphereEntry([0, 0.2, 0.3], [0, 0, 2], [0, 0, 0], 1), 0, "already inside");
  assert.equal(sphereEntry([0, 0, 2], [0, 0, 2], [0, 0, 0], 1), null, "not moving");
});

test("a whole marmot shows at every burrow, for a short player, a tall one and the desktop camera", () => {
  // During a round the discs and the gong are down in the hill: only the slab and the hill can hide a burrow.
  const wall = wallFrame();
  const hidden = (eye, point) => {
    for (let step = 1; step < 240; step++) {
      const share = step / 240;
      const on = eye.map((value, axis) => value + (point[axis] - value) * share);
      // The slab, with its darker stone a hand wider all round.
      const off = on.map((value, axis) => value - wall.centre[axis]);
      const depth = off[0] * wall.normal[0] + off[1] * wall.normal[1] + off[2] * wall.normal[2];
      const up = off[0] * wall.up[0] + off[1] * wall.up[1] + off[2] * wall.up[2];
      if (Math.abs(depth) < 0.03 && Math.abs(off[0]) < WALL.width / 2 + 0.15 && Math.abs(up) < WALL.height / 2 + 0.15) return "the slab";
      if (on[1] < groundHeight(on[0], on[2]) - 0.02) return "the hill";
    }
    return null;
  };
  for (const eye of [[0, 1.25, 0], [0, 1.6, 0], [0, 1.85, 0], [0, 1.66, 0.75]]) {
    BURROWS.forEach((burrow, index) => {
      const centre = [burrow.x, groundHeight(burrow.x, burrow.z) + MARMOT.rise, burrow.z];
      const flat = Math.hypot(centre[0] - eye[0], centre[2] - eye[2]);
      const side = [-(centre[2] - eye[2]) / flat, (centre[0] - eye[0]) / flat];
      // The middle of the marmot, both of its sides and the top of its head.
      const reach = MARMOT.radius * 0.8;
      const outline = [centre, [centre[0] + side[0] * reach, centre[1], centre[2] + side[1] * reach], [centre[0] - side[0] * reach, centre[1], centre[2] - side[1] * reach], [centre[0], centre[1] + reach, centre[2]]];
      for (const point of outline) assert.equal(hidden(eye, point), null, `burrow ${index} from an eye at ${eye.join(", ")}`);
    });
  }
});

test("the slingshot's ball at rest does not stand between the player and a marmot", () => {
  const ballFor = (bench) => [FORK.x + FORK.pouch[0], bench + FORK.rise + FORK.pouch[1], FORK.z + FORK.pouch[2]];
  const clear = (eye, point, bench) => sphereEntry(eye, point, ballFor(bench), FORK.ball) === null;
  BURROWS.forEach((burrow, index) => {
    const ground = groundHeight(burrow.x, burrow.z);
    const reach = MARMOT.radius * 0.8;
    // In the headset the bench follows the player: the belly, the middle and the head all show.
    for (const height of [1.25, 1.6, 1.85]) {
      for (const up of [MARMOT.rise - 0.15, MARMOT.rise, MARMOT.rise + reach]) {
        assert.ok(clear([0, height, 0], [burrow.x, ground + up, burrow.z], benchHeight(height)), `burrow ${index}, ${up.toFixed(2)} m up, from eyes at ${height} m`);
      }
    }
    // The desktop camera stands further back and sees lower over the bench: the middle and the head show.
    for (const up of [MARMOT.rise, MARMOT.rise + reach]) {
      assert.ok(clear([0, 1.66, 0.75], [burrow.x, ground + up, burrow.z], 0.98), `burrow ${index}, ${up.toFixed(2)} m up, from the desktop camera`);
    }
  });
});

test("burrows keep clear of each other, of the posts and of the player's bench", () => {
  BURROWS.forEach((burrow, index) => {
    for (const other of BURROWS.slice(index + 1)) assert.ok(Math.hypot(burrow.x - other.x, burrow.z - other.z) > 1.1, `burrows ${index} and a later one overlap`);
    for (const post of [...TARGETS, GONG]) assert.ok(Math.hypot(burrow.x - post.x, burrow.z - post.z) > 0.8, `burrow ${index} is at the foot of a post`);
    for (const pot of POTS) assert.ok(Math.hypot(burrow.x - pot.x, burrow.z - pot.z) > 1.8, `burrow ${index} is under the bench`);
    const reach = Math.hypot(burrow.x, burrow.z);
    assert.ok(reach > 2.5 && reach < 7.6, `burrow ${index} is ${reach.toFixed(1)} m away: within a throw`);
    // Not up against the slab's foot either: a marmot needs room to come out in front of it.
    const inFront = Math.abs(burrow.x) < WALL.width / 2 + MARMOT.radius && burrow.z < WALL.z + 0.4 && burrow.z > WALL.z - 1.2;
    assert.ok(!inFront, `burrow ${index} is inside the slab`);
  });
  // Further is worth more.
  const byReach = [...BURROWS].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).map((burrow) => burrow.points);
  assert.deepEqual(byReach, [...byReach].sort((a, b) => a - b));
  assert.deepEqual([...new Set(byReach)], [10, 20, 30]);
});
