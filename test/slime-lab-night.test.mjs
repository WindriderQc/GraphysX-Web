// Slime lab: a night of three rounds, its pauses, its glows and its moons. No browser, no headset.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BURROWS } from "../src/slime-lab/field.ts";
import { NIGHT, Night, moonsFor, nightStages } from "../src/slime-lab/night.ts";
import { MarmotRound, ROUND } from "../src/slime-lab/round.ts";

const STEP = 1 / 72;
const tally = (score, hits, escaped) => ({ score, hits, escaped });

test("a night climbs the hill: the three near burrows, then five, then all seven", () => {
  const stages = nightStages(BURROWS);
  assert.deepEqual(stages.map((stage) => stage.name), ["le pied", "le flanc", "la crête"]);
  assert.deepEqual(stages.map((stage) => stage.open), [[0, 1, 2], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5, 6]]);
  assert.deepEqual(stages.map((stage) => Math.max(...stage.open.map((burrow) => BURROWS[burrow].points))), [10, 20, 30], "each round reaches one row further");
  assert.deepEqual(stages.map((stage) => stage.tuning.seconds), [45, 45, 45], "45 s a round unless told otherwise");
  assert.deepEqual(nightStages(BURROWS, 30).map((stage) => stage.tuning.seconds), [30, 30, 30]);
  assert.equal(NIGHT.seconds, 45);

  // Each round asks a little more than the one before.
  for (let index = 1; index < stages.length; index++) {
    const [before, now] = [stages[index - 1].tuning, stages[index].tuning];
    assert.ok(now.most >= before.most, "no fewer marmots together");
    assert.ok(now.crowd[0] <= before.crowd[0] && now.crowd[1] <= before.crowd[1], "and sooner");
    assert.ok(now.dwell[0] < before.dwell[0] && now.dwell[1] < before.dwell[1], "they stay less long");
    assert.ok(now.gap[0] < before.gap[0] && now.gap[1] < before.gap[1], "and the next one waits less");
    assert.ok(now.goldenChance > before.goldenChance, "the golden one comes more often");
  }
  assert.equal(stages[0].tuning.most, 2, "the foot of the hill never shows three marmots at once");
  assert.ok(stages[0].tuning.dwell[1] > ROUND.dwell[0], "and its marmots stay longer than the lab's ever did");
  // The whole night is calmer than the lab's one round: moons count marmots missed.
  for (const { tuning } of stages) assert.ok(tuning.dwell[1] > ROUND.dwell[1] && tuning.gap[1] > ROUND.gap[1], "longer stays and longer waits than the lab's");

  // A hill with fewer rows still gets three rounds, the last one with every burrow.
  const flat = nightStages([{ points: 10 }, { points: 10 }, { points: 20 }]);
  assert.deepEqual(flat.map((stage) => stage.open), [[0, 1], [0, 1, 2], [0, 1, 2]]);
});

test("the gong starts the night, then each next round; a round cannot be struck away", () => {
  const night = new Night(nightStages(BURROWS));
  assert.deepEqual([night.phase, night.next?.name, night.glows, night.moons], ["idle", "le pied", 0, 0]);
  assert.equal(night.finish(tally(50, 2, 1)), false, "nothing to finish before the gong");
  assert.equal(night.played.length, 0);

  assert.equal(night.strike()?.name, "le pied");
  assert.deepEqual([night.phase, night.stage, night.current.name, night.next], ["round", 0, "le pied", null]);
  assert.equal(night.strike(), null, "a strike during a round changes nothing");
  assert.deepEqual([night.phase, night.stage], ["round", 0]);

  assert.equal(night.finish(tally(60, 5, 3)), false);
  assert.deepEqual([night.phase, night.stage, night.current.name, night.next?.name], ["pause", 0, "le pied", "le flanc"]);
  assert.deepEqual([night.glows, night.hits, night.out], [60, 5, 8]);
  assert.equal(night.finish(tally(999, 9, 9)), false, "a round is finished once");
  assert.equal(night.glows, 60);

  assert.equal(night.strike()?.name, "le flanc");
  assert.deepEqual([night.phase, night.stage], ["round", 1]);
  assert.equal(night.finish(tally(110, 6, 5)), false);
  assert.equal(night.strike()?.name, "la crête");
  assert.equal(night.finish(tally(170, 7, 4)), true, "the third round ends the night");
  assert.deepEqual([night.phase, night.stage, night.short, night.next?.name], ["dawn", 2, false, "le pied"]);
  assert.deepEqual([night.glows, night.hits, night.out, night.moons], [340, 18, 30, 2], "glows add up; 18 of 30 is 60 %: two moons");

  // The result stays as long as nobody strikes the gong.
  for (let frame = 0; frame < 72 * 300; frame++) assert.equal(night.update(STEP), false);
  assert.deepEqual([night.phase, night.glows], ["dawn", 340]);

  assert.equal(night.strike()?.name, "le pied", "the gong after the dawn starts another night");
  assert.deepEqual([night.phase, night.stage, night.played.length, night.glows, night.moons], ["round", 0, 0, 0, 0], "from nothing");
});

test("a pause ends the night after a minute without a throw, and keeps what was earned", () => {
  const night = new Night(nightStages(BURROWS));
  // No clock runs before the night, nor during a round.
  for (let frame = 0; frame < 72 * 90; frame++) assert.equal(night.update(STEP), false);
  night.strike();
  for (let frame = 0; frame < 72 * 90; frame++) assert.equal(night.update(STEP), false);
  assert.equal(night.phase, "round");
  night.finish(tally(70, 4, 2));

  const wait = (seconds) => {
    let ended = 0;
    for (let frame = 0; frame < Math.round(seconds * 72); frame++) ended += Number(night.update(STEP));
    return ended;
  };
  assert.equal(wait(59), 0);
  assert.ok(night.quiet > 58.9 && night.quiet < 59.1);
  // A blob at the slab, at a disc, anywhere: the player is still there.
  night.threw();
  assert.equal(night.quiet, 0);
  assert.equal(wait(59), 0, "a throw gives the pause its full minute back");
  assert.equal(night.phase, "pause");
  assert.equal(wait(1.1), 1, "the night ends once, on the frame the minute is up");
  assert.deepEqual([night.phase, night.short, night.stage, night.played.length], ["dawn", true, 0, 1]);
  assert.deepEqual([night.glows, night.hits, night.out, night.moons], [70, 4, 6, 2], "the one round played still counts");
  assert.equal(wait(120), 0);

  // A strike in time goes on instead, and the following pause has its own minute.
  assert.equal(night.strike()?.name, "le pied");
  assert.equal(night.short, false);
  night.finish(tally(30, 3, 3));
  assert.equal(wait(45), 0);
  assert.equal(night.strike()?.name, "le flanc");
  night.finish(tally(40, 2, 6));
  assert.equal(night.quiet, 0);
  assert.equal(wait(59), 0);
  assert.equal(wait(1.1), 1);
  assert.deepEqual([night.phase, night.short, night.glows, night.played.length], ["dawn", true, 70, 2]);

  // The length of the wait is a setting like the others.
  const brief = new Night(nightStages(BURROWS), { ...NIGHT, quiet: 5 });
  brief.strike();
  brief.finish(tally(10, 1, 0));
  let frames = 0;
  while (!brief.update(STEP)) frames++;
  assert.ok(Math.abs(frames * STEP - 5) < 0.05, `five seconds: ${(frames * STEP).toFixed(2)}`);
});

test("moons come from the share of marmots hit, not from how many came out", () => {
  assert.deepEqual(NIGHT.moons, [0.4, 0.6, 0.8]);
  assert.equal(moonsFor(0, 0), 0, "a night where nobody came out earns nothing");
  assert.equal(moonsFor(5, 0), 0);
  const of100 = (hits) => moonsFor(hits, 100);
  assert.deepEqual([0, 39, 40, 59, 60, 79, 80, 100].map(of100), [0, 0, 1, 1, 2, 2, 3, 3]);
  // Exactly on a threshold counts, whatever the numbers that make the share.
  assert.deepEqual([moonsFor(2, 5), moonsFor(3, 5), moonsFor(4, 5), moonsFor(12, 15), moonsFor(9, 15), moonsFor(6, 15)], [1, 2, 3, 3, 2, 1]);
  // A slow night is worth as much as a fast one.
  assert.equal(moonsFor(8, 10), moonsFor(40, 50));
  assert.equal(moonsFor(3, 10, [0.25, 0.5, 0.75]), 1, "the thresholds are a setting");

  // A night adds its rounds up before taking the share: 2 of 8, then 10 of 12, is 12 of 20.
  const night = new Night(nightStages(BURROWS));
  night.strike();
  night.finish(tally(20, 2, 6));
  assert.equal(night.moons, 0);
  night.strike();
  night.finish(tally(150, 10, 2));
  assert.deepEqual([night.hits, night.out, night.moons], [12, 20, 2]);
});

test("a seeded night played through with the round: each round keeps to its burrows and its crowd", () => {
  const play = (seed, catchAll) => {
    const stages = nightStages(BURROWS);
    const night = new Night(stages);
    const round = new MarmotRound(BURROWS);
    const story = [];
    for (let index = 0; index < stages.length; index++) {
      const stage = night.strike();
      assert.equal(stage, stages[index]);
      assert.equal(round.start(seed + index, stage), true);
      const seen = { used: new Set(), most: 0, pops: 0, golden: 0, seconds: 0 };
      let over = false;
      while (!over) {
        const events = round.update(STEP);
        if (round.phase === "playing") {
          seen.seconds += STEP;
          seen.most = Math.max(seen.most, round.out);
          if (catchAll) for (const burrow of stage.open) round.hit(burrow);
        }
        for (const event of events) {
          if (event.type === "pop") {
            seen.used.add(event.burrow);
            seen.pops++;
            seen.golden += Number(event.golden);
          }
          if (event.type === "end") over = true;
        }
        assert.equal(night.update(STEP), false, "the night's own clock does not run during a round");
      }
      assert.ok(Math.abs(seen.seconds - NIGHT.seconds) < 0.1, `round ${index} lasted ${seen.seconds.toFixed(2)} s`);
      assert.ok([...seen.used].every((burrow) => stage.open.includes(burrow)), `round ${index} used only its own burrows: ${[...seen.used]}`);
      assert.ok(seen.most <= stage.tuning.most, `round ${index}: ${seen.most} out together`);
      assert.equal(night.finish(round), index === stages.length - 1, "the round itself is the tally");
      story.push({ ...seen, used: [...seen.used].sort(), score: round.score, hits: round.hits, escaped: round.escaped });
      // The round's own result runs out while the night waits: the gong can be struck either way.
      for (let frame = 0; frame < 72 * (index === 1 ? ROUND.results + 2 : 2); frame++) round.update(STEP);
    }
    assert.equal(night.phase, "dawn");
    assert.equal(night.glows, story.reduce((sum, stage) => sum + stage.score, 0));
    assert.equal(night.out, story.reduce((sum, stage) => sum + stage.hits + stage.escaped, 0));
    return { night, story };
  };

  const untouched = play(7, false);
  assert.deepEqual(untouched.story, play(7, false).story, "the same seed replays the same night");
  assert.deepEqual([untouched.night.glows, untouched.night.hits, untouched.night.moons], [0, 0, 0]);
  const sent = untouched.story.map((stage) => stage.pops);
  assert.ok(sent[0] >= 12 && sent[0] < sent[1] && sent[1] < sent[2] && sent[2] <= 40, `each round sends more marmots than the one before, never a flood: ${sent}`);
  assert.deepEqual(untouched.story[0].used, [0, 1, 2], "the first round uses its three burrows");
  assert.ok(untouched.story[1].used.some((burrow) => burrow >= 3), "the second reaches the sides");
  assert.ok(untouched.story[2].used.some((burrow) => burrow >= 5), "the third reaches the ridge");
  assert.deepEqual(untouched.story.map((stage) => stage.most), [2, 3, 3]);

  const caught = play(7, true);
  assert.equal(caught.night.moons, 3, "a night where every marmot is hit is a full moon");
  assert.equal(caught.night.hits, caught.night.out);
  assert.ok(caught.night.glows >= caught.night.hits * 10, `${caught.night.glows} glows for ${caught.night.hits} marmots`);
});
