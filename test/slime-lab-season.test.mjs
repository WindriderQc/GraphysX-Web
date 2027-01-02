// Slime et Marmottes: the season of seven nights, its moon stones, what the device keeps of it, and
// the first night's patient marmot. No browser, no headset.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BURROWS } from "../src/slime-lab/field.ts";
import { NIGHT, Night, nightStages } from "../src/slime-lab/night.ts";
import { MarmotRound, ROUND } from "../src/slime-lab/round.ts";
import { SEASON, SEASON_NAME, SEASON_VERSION, Season, TITLE, nightSetup } from "../src/slime-lab/season.ts";

const STEP = 1 / 72;
/** Run a round for `seconds` at the headset's frame rate; `each` sees the events of every frame. */
function run(round, seconds, each = () => {}) {
  for (let frame = 0; frame < Math.round(seconds / STEP); frame++) each(round.update(STEP), frame * STEP);
}
/** A season whose nights have these best moons, in order; null for a night never played. */
function seasonOf(...moons) {
  const season = new Season();
  moons.forEach((best, night) => { if (best !== null) season.finish(night, best); });
  return season;
}
const playable = (season) => season.best.map((_, night) => season.playable(night));

test("the game has a name, its first season too, and a season is seven nights of three moons", () => {
  assert.equal(TITLE, "Slime et Marmottes");
  assert.equal(SEASON_NAME, "La Veillée");
  assert.deepEqual([SEASON.nights, SEASON.moons, SEASON.patient], [7, 3, 1]);
  assert.equal(SEASON.moons, NIGHT.moons.length, "a night earns as many moons as night.ts has thresholds");
  const season = new Season();
  assert.deepEqual(season.best, [-1, -1, -1, -1, -1, -1, -1]);
  assert.deepEqual([season.count, season.moons, season.room, season.complete], [0, 0, 21, false]);
});

test("the gong starts the first night that has never been played", () => {
  const season = new Season();
  assert.equal(season.next, 0, "a new season starts with its first night");
  for (let night = 0; night < 6; night++) {
    assert.deepEqual(season.finish(night, 1), { first: true, better: false });
    assert.equal(season.next, night + 1, "each night that ends opens the one after it");
    assert.equal(season.complete, false);
  }
  // A night played again does not move the gong on, whatever it earned.
  season.finish(2, 3);
  assert.equal(season.next, 6);
  // Nor does a night with no moon at all hold it back: it was played.
  assert.equal(seasonOf(0).next, 1);
});

test("once the seven nights are played the gong offers the one with the fewest moons, the earliest of them", () => {
  const season = seasonOf(2, 1, 3, 0, 2, 0, 1);
  assert.deepEqual([season.complete, season.count, season.moons], [true, 7, 9]);
  assert.equal(season.next, 3, "the fourth night has no moon, and comes before the sixth");
  season.finish(3, 2);
  assert.equal(season.next, 5);
  season.finish(5, 1);
  assert.equal(season.next, 1, "then the earliest of the nights that have one moon");
  // A season with all its moons still has a gong: the first night again.
  const full = seasonOf(3, 3, 3, 3, 3, 3, 3);
  assert.deepEqual([full.moons, full.room, full.next], [21, 21, 0]);
});

test("a stone plays its night again once it has been played; the next night's stone starts it; the others sleep", () => {
  assert.deepEqual(playable(new Season()), [true, false, false, false, false, false, false], "on a new season only the first stone answers");
  assert.deepEqual(playable(seasonOf(2, 0)), [true, true, true, false, false, false, false], "two nights played, and the third to start");
  assert.deepEqual(playable(seasonOf(1, 1, 1, 1, 1, 1, 1)), [true, true, true, true, true, true, true]);
  // A night that was read back played beyond one that was not: it stays playable, and the gap is the next night.
  const gap = seasonOf(2, null, 1);
  assert.equal(gap.next, 1);
  assert.deepEqual(playable(gap), [true, true, true, false, false, false, false]);
  const season = new Season();
  for (const stone of [-1, 7, 1.5, Number.NaN, undefined]) assert.equal(season.playable(stone), false, `no such stone: ${stone}`);
});

test("a stone keeps the best moons its night has had", () => {
  const season = new Season();
  assert.deepEqual(season.finish(0, 1), { first: true, better: false });
  assert.deepEqual(season.finish(0, 3), { first: false, better: true });
  assert.deepEqual(season.finish(0, 2), { first: false, better: false }, "a lesser night takes nothing away");
  assert.deepEqual(season.finish(0, 3), { first: false, better: false }, "the same again is not better");
  assert.equal(season.best[0], 3);
  assert.deepEqual([season.played(0), season.played(1), season.played(9)], [true, false, false]);
  // More than a night can earn is three moons; less than none is none; half a moon is not a moon.
  assert.deepEqual([seasonOf(9).best[0], seasonOf(-2).best[0], seasonOf(2.9).best[0]], [3, 0, 2]);
  // A night that is not of the season, or moons that are not a number, change nothing.
  const before = season.write();
  for (const [night, moons] of [[7, 2], [-1, 2], [1.5, 2], [1, Number.NaN], [1, Infinity]]) {
    assert.deepEqual(season.finish(night, moons), { first: false, better: false });
  }
  assert.equal(season.write(), before);
});

test("the season is written to the device as a version and one character a night, and read back whole", () => {
  assert.equal(SEASON_VERSION, 1);
  assert.equal(new Season().write(), '{"v":1,"nights":"-------"}');
  const season = seasonOf(2, 0, 3, 1);
  assert.equal(season.write(), '{"v":1,"nights":"2031---"}');
  const back = Season.read(season.write());
  assert.deepEqual(back.best, [2, 0, 3, 1, -1, -1, -1]);
  assert.deepEqual([back.next, back.count, back.moons], [4, 4, 6]);
  assert.equal(back.write(), season.write(), "what is read back is written the same");
  const full = seasonOf(3, 3, 3, 3, 3, 3, 3);
  assert.deepEqual(Season.read(full.write()).best, full.best);
});

test("whatever the device holds, a season comes out of it that can be played", () => {
  const fresh = [-1, -1, -1, -1, -1, -1, -1];
  // Nothing stored, and things that are not a season at all.
  for (const text of [null, undefined, "", "lune", "42", "null", "[]", '"2031---"', '{"v":1,"nights":"2031', 7, {}]) {
    assert.deepEqual(Season.read(text).best, fresh, `a new season from ${JSON.stringify(text)}`);
  }
  // Another version is not read: its nights may not mean the same.
  assert.deepEqual(Season.read('{"v":0,"nights":"2031---"}').best, fresh);
  assert.deepEqual(Season.read('{"v":2,"nights":"2031---"}').best, fresh);
  assert.deepEqual(Season.read('{"nights":"2031---"}').best, fresh);
  // The right version with nights that are not text.
  assert.deepEqual(Season.read('{"v":1,"nights":[2,0,3]}').best, fresh);
  assert.deepEqual(Season.read('{"v":1}').best, fresh);
  // Damaged: every night that can be read is kept, the others have never been played.
  assert.deepEqual(Season.read('{"v":1,"nights":"2?3"}').best, [2, -1, 3, -1, -1, -1, -1], "cut short, with a sign that means nothing");
  assert.deepEqual(Season.read('{"v":1,"nights":"27x 1-3"}').best, [2, -1, -1, -1, 1, -1, 3], "seven moons is not a night's, a letter and a space neither");
  assert.deepEqual(Season.read('{"v":1,"nights":"1111111333"}').best, [1, 1, 1, 1, 1, 1, 1], "nights beyond the seventh are left out");
  // And what comes out can always be played on: a next night, a stone that answers, a text to write.
  for (const text of [null, "lune", '{"v":1,"nights":"2?3"}', '{"v":1,"nights":"3333333"}']) {
    const season = Season.read(text);
    assert.ok(season.next >= 0 && season.next < 7 && season.playable(season.next), `the gong has a night to start after ${text}`);
    assert.equal(Season.read(season.write()).write(), season.write());
  }
});

test("the first night's first round has one patient marmot; every other round is the plain night's", () => {
  const stages = nightStages(BURROWS);
  const first = nightSetup(0, 0, stages[0]);
  assert.deepEqual(first, { ...stages[0], tuning: { ...stages[0].tuning, patient: 1 } }, "the plain first round, and one marmot that waits");
  assert.equal(stages[0].tuning.patient, undefined, "the plain night itself is left as it was");
  assert.equal(nightSetup(0, 1, stages[1]), stages[1], "the first night's second round is the plain one");
  assert.equal(nightSetup(0, 2, stages[2]), stages[2]);
  for (let night = 1; night < SEASON.nights; night++) {
    stages.forEach((stage, index) => assert.equal(nightSetup(night, index, stage), stage, `night ${night + 1} plays the plain night for now`));
  }
  assert.equal(nightSetup(0, 0, stages[0], { ...SEASON, patient: 0 }), stages[0], "a season without a tutorial changes nothing");
});

test("a patient marmot waits to be hit: the round's time stands still, and nobody else comes out", () => {
  assert.equal(ROUND.patient, 0, "no round has one unless its setup says so");
  const stage = nightSetup(0, 0, nightStages(BURROWS)[0]);
  const round = new MarmotRound(BURROWS);
  round.start(7, stage);
  run(round, ROUND.countdown + STEP);
  assert.equal(round.phase, "playing");
  assert.equal(round.waiting, false, "nobody is out yet");
  // The first marmot comes out of a near burrow, and is the patient one.
  let popped = null;
  run(round, 2, (events) => { popped ??= events.find((event) => event.type === "pop") ?? null; });
  assert.ok(popped && popped.burrow <= 2 && !popped.golden, `a plain marmot out of a near burrow: ${JSON.stringify(popped)}`);
  const marmot = round.marmots[popped.burrow];
  assert.deepEqual([marmot.patient, marmot.phase, round.waiting], [true, "out", true]);
  const held = round.left;
  assert.ok(held > stage.tuning.seconds - 1, `the round had hardly begun: ${held}`);

  // Five minutes without a throw: it is still there, the clock has not moved, nothing else happened.
  const seen = [];
  run(round, 300, (events) => seen.push(...events));
  assert.deepEqual(seen, [], "no escape, no other marmot, no last seconds, no end");
  assert.deepEqual([round.phase, round.left, round.progress, round.out, round.escaped], ["playing", held, 1 - held / stage.tuning.seconds, 1, 0]);
  assert.deepEqual([marmot.phase, marmot.out, round.hittable(popped.burrow)], ["out", 1, true]);

  // Hit: the round goes on as any other, and the marmots that follow do not wait.
  assert.equal(round.hit(popped.burrow), BURROWS[popped.burrow].points);
  assert.equal(round.waiting, false);
  const after = [];
  run(round, stage.tuning.seconds + STEP, (events) => after.push(...events));
  assert.equal(round.phase, "results", "its time then runs out as usual");
  assert.ok(after.filter((event) => event.type === "pop").length > 8, "the other marmots came out");
  assert.ok(round.escaped > 8, `and left by themselves when nobody threw: ${round.escaped}`);
  assert.deepEqual(after.filter((event) => event.type === "hurry").map((event) => event.left), [5, 4, 3, 2, 1]);
  assert.ok(round.marmots.every((other) => other.phase === "hidden" || other.phase === "sinking" || !other.patient), "nobody waits any more");

  // The next round of the same hill has no patient marmot: a setup holds for one round only.
  round.start(7);
  run(round, ROUND.countdown + STEP);
  let waited = false;
  run(round, 20, () => { waited ||= round.waiting; });
  assert.equal(waited, false);
  assert.ok(round.escaped > 0, "its first marmot left by itself");
});

test("the wait only takes time out of the round: the marmots that follow are the ones a plain round sends", () => {
  /** The marmots of a seeded round whose first one is hit as soon as it is fully out: [burrow, golden], in order. */
  const story = (setup) => {
    const round = new MarmotRound(BURROWS);
    round.start(11, setup);
    run(round, ROUND.countdown + STEP);
    const pops = [];
    let first = -1;
    run(round, setup.tuning.seconds + 5, (events) => {
      for (const event of events) if (event.type === "pop") pops.push([event.burrow, event.golden]);
      if (first < 0 && pops.length) first = pops[0][0];
      if (round.hits === 0 && first >= 0 && round.marmots[first].phase === "out") round.hit(first);
    });
    return { pops, patient: "patient" in setup.tuning };
  };
  const plain = nightStages(BURROWS)[0];
  const [without, withOne] = [story(plain), story(nightSetup(0, 0, plain))];
  assert.deepEqual([without.patient, withOne.patient], [false, true]);
  assert.ok(without.pops.length > 10);
  // The same generator makes the same choices, whether the first marmot waited or was simply hit in time.
  assert.deepEqual(withOne.pops.slice(0, 8), without.pops.slice(0, 8));
  // And a setup that says "none" is the plain round, marmot for marmot.
  const none = story({ ...plain, tuning: { ...plain.tuning, patient: 0 } });
  assert.deepEqual(none.pops, without.pops);
});

test("a first night played through: its first marmot is always hit, so the tutorial cannot be failed", () => {
  const stages = nightStages(BURROWS);
  const night = new Night(stages);
  const round = new MarmotRound(BURROWS);
  for (let index = 0; index < stages.length; index++) {
    const stage = night.strike();
    round.start(20 + index, nightSetup(0, index, stage));
    run(round, ROUND.countdown + STEP);
    let waits = 0;
    while (round.phase === "playing") {
      if (round.waiting) {
        waits++;
        // The player takes four seconds to understand, then throws.
        if (waits > 4 * 72) round.marmots.forEach((marmot, burrow) => { if (marmot.patient) round.hit(burrow); });
      }
      round.update(STEP);
    }
    assert.equal(waits > 0, index === 0, `only the first round waits: round ${index + 1}`);
    assert.equal(night.finish(round), index === stages.length - 1);
  }
  assert.equal(night.phase, "dawn");
  assert.equal(night.hits, 1, "the one marmot that waited");
  assert.ok(night.out > 40, `and the night sent its marmots as usual: ${night.out}`);
  const season = new Season();
  assert.deepEqual(season.finish(0, night.moons), { first: true, better: false });
  assert.deepEqual([season.best[0], season.next], [0, 1], "a first night with one marmot hit earns no moon, and opens the second night");
});
