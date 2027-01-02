// Slime et Marmottes: what each of the season's seven nights has of its own (traits.ts), as
// round.ts plays it: twins, mist, wind, shy ones, colours asked for and the Doyenne's farewell; the
// trial night of the page's address; where the third pot stands. No browser, no headset: whether a
// five-year-old understands a night without reading, and whether bare hands keep up with it, is for
// the headset to say.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BURROWS, FORK, POTS, POT_GIRTH, POT_RADIUS, THIRD_POT } from "../src/slime-lab/field.ts";
import { Lesson, MATHS, classBurrows, sightPairs } from "../src/slime-lab/lesson.ts";
import { NIGHT, moonsFor, nightStages } from "../src/slime-lab/night.ts";
import { MarmotRound, ROUND } from "../src/slime-lab/round.ts";
import { SEASON, nightSetup } from "../src/slime-lab/season.ts";
import { Mist, NIGHTS, THIRD_COLOR, TRAITS, Wind, mistBurrows, traitOf, traitSetup, trialNight, tunedNights, windDrift, windStrength } from "../src/slime-lab/traits.ts";

const STEP = 1 / 72;
const STAGES = nightStages(BURROWS, NIGHT.seconds);
const [TWINS, MIST, WIND, SHY, WISH, ELDER] = [1, 2, 3, 4, 5, 6];
/** The setup of round `stage` of night `night` of the season, as clearing.ts makes it. */
const setupOf = (night, stage, tuning = NIGHTS) => traitSetup(night, stage, STAGES.length, nightSetup(night, stage, STAGES[stage]), tuning);
/** A round of that night, started from this seed. */
function roundOf(night, stage, seed, tuning = NIGHTS) {
  const round = new MarmotRound(BURROWS);
  round.start(seed, setupOf(night, stage, tuning));
  return round;
}
/**
 * Play a round to its results. `each` sees every frame's events and may hit; it is given the frame's
 * time since the round was started. Returns every event, with the second it came at.
 */
function play(round, each = () => {}, most = 400) {
  const events = [];
  for (let frame = 0; round.phase !== "results" && frame < most * 72; frame++) {
    const now = round.update(STEP);
    for (const event of now) events.push({ ...event, at: frame * STEP });
    each(now, frame * STEP);
  }
  assert.equal(round.phase, "results", "the round reaches its end");
  return events;
}
const pops = (events) => events.filter((event) => event.type === "pop");
/** Marmots that came out in a whole night nobody plays, from this seed. */
function nightOut(night, seed) {
  let out = 0;
  STAGES.forEach((_, stage) => {
    const round = roundOf(night, stage, seed + stage);
    // The first night's first marmot waits to be hit, and so does the Doyenne: someone hits them.
    play(round, () => round.marmots.forEach((marmot, burrow) => { if (marmot.patient && round.hittable(burrow)) round.hit(burrow); }));
    out += round.hits + round.escaped;
  });
  return out;
}

test("the season's seven nights each have a name, in the order they are played", () => {
  assert.equal(TRAITS.length, SEASON.nights);
  assert.deepEqual(TRAITS.map((trait) => trait.kind), ["first", "twins", "mist", "wind", "shy", "wish", "elder"]);
  assert.equal(new Set(TRAITS.map((trait) => trait.name)).size, 7, "no two nights share a name");
  for (const trait of TRAITS) assert.ok(trait.name.length > 0 && trait.note.length > 0 && `${trait.name} : ${trait.note}`.length <= 52, `${trait.kind} fits on a line of the slab`);
  assert.equal(traitOf(1).kind, "twins");
  assert.equal(traitOf(6).kind, "elder");
  assert.equal(traitOf(-1).kind, "first", "a night that is not of the season has the first one's");
  assert.equal(traitOf(7).kind, "first");
});

test("the first night is the season's as it was: a trait changes nothing in it, nor in a night that is not of the season", () => {
  STAGES.forEach((stage, index) => {
    const plain = nightSetup(0, index, stage);
    assert.equal(traitSetup(0, index, STAGES.length, plain), plain, "the very setup season.ts made, not a copy");
    assert.equal(traitSetup(-1, index, STAGES.length, stage), stage);
    assert.equal(traitSetup(7, index, STAGES.length, stage), stage);
  });
  assert.equal(setupOf(0, 0).tuning.patient, 1, "with its marmot that waits");
});

test("what the nights add is off in a plain round: the lab's round is dealt as it always was", () => {
  assert.deepEqual([ROUND.twins, ROUND.peek, ROUND.wishes, ROUND.goldenAlone, ROUND.farewell], [0, 0, 0, false, 0]);
  const round = new MarmotRound(BURROWS);
  round.start(11);
  const events = play(round);
  for (const event of pops(events)) assert.deepEqual(Object.keys(event).sort(), ["at", "burrow", "golden", "type"], "a marmot, and nothing more said of it");
  assert.ok(!events.some((event) => event.type === "leap"));
  assert.equal(round.struck, null);
  assert.equal(round.bows, 0);
  // Every night's settings turned to nothing give back the very round they were given.
  const none = tunedNights((name) => ({ jumelles: 0, timides: 0, couleurs: 0, vent: 0 })[name] ?? null);
  for (const night of [TWINS, WIND, SHY, WISH]) STAGES.forEach((stage, index) => assert.equal(setupOf(night, index, none), stage, `night ${night + 1}, round ${index + 1}`));
});

test("no night takes anything away: each sends about as many marmots as the plain one, and hitting none still ends it", () => {
  for (const seed of [3, 40, 777]) {
    const plain = nightOut(-1, seed);
    for (let night = 0; night < SEASON.nights; night++) {
      const out = nightOut(night, seed);
      assert.ok(out >= plain * 0.75 && out <= plain * 1.3, `night ${night + 1} from seed ${seed}: ${out} marmots against ${plain} in a plain night`);
    }
  }
});

// ---------------------------------------------------------------- 2. the twins

test("the twins: marmots come out two at a time, from two burrows, at the same moment and for as long", () => {
  for (const [stage, seed] of [[0, 5], [1, 6], [2, 7]]) {
    const round = roundOf(TWINS, stage, seed);
    let most = 0;
    const events = play(round, () => { most = Math.max(most, round.out); });
    const out = pops(events);
    const pairs = out.filter((event) => event.twin !== undefined);
    assert.ok(pairs.length >= out.length * 0.8, `round ${stage + 1}: ${pairs.length} of ${out.length} marmots have a twin`);
    for (const event of pairs) {
      const sister = pairs.find((other) => other.burrow === event.twin && other.twin === event.burrow && other.at === event.at);
      assert.ok(sister, "its twin comes in the same frame, and names it back");
      assert.notEqual(event.burrow, event.twin);
      assert.equal(event.golden, false, "the golden marmot has no twin");
    }
    assert.ok(most <= STAGES[stage].tuning.most, `never more out together than the round allows: ${most}`);
    assert.ok(most >= 2);
  }
});

test("the twins: one twin is a marmot like another, both are worth ten glows more", () => {
  const round = roundOf(TWINS, 0, 21);
  const earned = [];
  let alone = 0;
  play(round, (events) => {
    for (const event of events) {
      if (event.type !== "pop" || event.twin === undefined || event.burrow > event.twin) continue;
      earned.push({ first: event.burrow, second: event.twin, half: earned.length % 2 === 1 });
    }
    for (const pair of earned) {
      if (pair.done || !round.hittable(pair.first) || !round.hittable(pair.second)) continue;
      pair.done = true;
      const one = round.hit(pair.first);
      assert.equal(one, BURROWS[pair.first].points, "the first twin: what its burrow is worth");
      assert.deepEqual([round.struck.burrow, round.struck.twin], [pair.first, -1], "one twin alone makes no pair");
      // Every other pair is left at one twin: the sister goes home, and that is an ordinary miss.
      if (pair.half) {
        alone++;
        continue;
      }
      const two = round.hit(pair.second);
      assert.equal(two, BURROWS[pair.second].points + NIGHTS.twins.points, "the second twin: its burrow and the pair");
      assert.deepEqual([round.struck.burrow, round.struck.twin, round.struck.points], [pair.second, pair.first, two]);
    }
  });
  const whole = earned.filter((pair) => pair.done && !pair.half).length;
  assert.ok(whole >= 3 && alone >= 3, `${whole} pairs made, ${alone} left at one twin`);
  assert.equal(round.hits, whole * 2 + alone);
  assert.ok(round.escaped >= alone, "a twin left alone goes back down like any marmot");
});

// ---------------------------------------------------------------- 3. the mist

test("the mist: it lies over the burrows beyond the near row, and three marmots hit at one chase it from there", () => {
  const over = mistBurrows(BURROWS);
  const near = Math.min(...BURROWS.map((burrow) => burrow.points));
  assert.deepEqual(over, BURROWS.flatMap((burrow, index) => (burrow.points > near ? [index] : [])));
  assert.ok(over.length >= 4 && over.length < BURROWS.length, "the near burrows are left clear");
  const mist = new Mist(BURROWS);
  assert.deepEqual(mist.over, over);
  assert.equal(mist.left, 1);
  const [far] = over;
  assert.equal(mist.veil(far), 1);
  assert.equal(mist.veil(0), 0, "none over a near burrow");
  assert.equal(mist.touch(0), 0, "and a marmot hit there changes nothing");
  assert.equal(mist.left, 1);
  const thinned = [mist.touch(far), mist.touch(far), mist.touch(far)];
  assert.ok(thinned[0] < 1 && thinned[1] < thinned[0], "each marmot hit thins it");
  assert.equal(thinned[2], 0, "the third one clears it");
  assert.equal(mist.touch(far), 0, "and it does not go under nothing");
  assert.ok(Math.abs(mist.left - (1 - 1 / over.length)) < 1e-9);
  for (const burrow of over) for (let hit = 0; hit < NIGHTS.mist.hits; hit++) mist.touch(burrow);
  assert.equal(mist.left, 0, "a whole hill can be cleared");
  mist.reset();
  assert.equal(mist.left, 1, "another night, and the mist is whole again");
});

test("the mist: the first round is the plain one, and the rounds that open misted burrows give more time", () => {
  assert.equal(setupOf(MIST, 0), STAGES[0], "no misted burrow is open at the foot of the hill");
  assert.ok(!STAGES[0].open.some((burrow) => mistBurrows(BURROWS).includes(burrow)));
  for (const stage of [1, 2]) {
    const { dwell } = setupOf(MIST, stage).tuning;
    assert.ok(STAGES[stage].open.some((burrow) => mistBurrows(BURROWS).includes(burrow)));
    assert.deepEqual(dwell, STAGES[stage].tuning.dwell.map((seconds) => seconds * NIGHTS.mist.dwell));
    assert.ok(dwell[0] > STAGES[stage].tuning.dwell[0]);
  }
  // How thick it is drawn is the address's to change, and nothing else moves with it.
  const thin = tunedNights((name) => (name === "brume" ? 0.25 : null));
  assert.equal(thin.mist.density, 0.25);
  assert.deepEqual({ ...thin.mist, density: NIGHTS.mist.density }, NIGHTS.mist);
});

// ---------------------------------------------------------------- 4. the wind

test("the wind: every round begins in a calm, and gusts come from one side then the other, never harder than the round says", () => {
  for (const [stage, seed] of [[0, 1], [1, 2], [2, 3]]) {
    const strength = windStrength(stage);
    assert.equal(strength, NIGHTS.wind.strength[stage]);
    const wind = new Wind();
    wind.start(strength, seed);
    const gusts = [];
    let calm = 0;
    let was = false;
    let jump = 0;
    for (let frame = 0; frame < NIGHT.seconds * 72; frame++) {
      const before = wind.push;
      wind.update(STEP, true);
      jump = Math.max(jump, Math.abs(wind.push - before));
      assert.ok(Math.abs(wind.push) <= strength + 1e-9);
      if (wind.gusting && !was) gusts.push(wind.side);
      if (!gusts.length) calm += STEP;
      was = wind.gusting;
    }
    assert.ok(calm >= NIGHTS.wind.lull[0] - STEP, `round ${stage + 1}: ${calm.toFixed(2)} s of calm before the first gust`);
    assert.ok(gusts.length >= 6, `${gusts.length} gusts in a round`);
    gusts.forEach((side, index) => { if (index) assert.equal(side, -gusts[index - 1], "each gust comes from the other side"); });
    assert.ok(jump < strength * 0.05, `a gust rises over a moment, never at once: ${jump.toFixed(3)} m/s² a frame at most`);
  }
  assert.ok(windStrength(0) < windStrength(1) && windStrength(1) < windStrength(2), "it blows harder as the night climbs");
  assert.equal(windStrength(9), windStrength(2));
});

test("the wind: it drops while nothing is played, and its gusts wait; a seed gives the same gusts again", () => {
  const wind = new Wind();
  wind.start(2, 44);
  while (!wind.gusting || Math.abs(wind.push) < 1.9) wind.update(STEP, true);
  const side = wind.side;
  // A pause, a countdown, a marmot that waits: three seconds without wind.
  for (let frame = 0; frame < 3 * 72; frame++) wind.update(STEP, false);
  assert.ok(Math.abs(wind.push) < 0.01, `dropped: ${wind.push}`);
  assert.deepEqual([wind.gusting, wind.side], [true, side], "the gust was not spent meanwhile");
  wind.update(STEP, true);
  assert.ok(Math.sign(wind.push) === side && Math.abs(wind.push) < 0.2, "it picks up again, gently");
  const trace = (seed) => {
    const gusty = new Wind();
    gusty.start(2, seed);
    return Array.from({ length: 20 * 72 }, () => (gusty.update(STEP, true), gusty.push));
  };
  assert.deepEqual(trace(9), trace(9));
  assert.notDeepEqual(trace(9), trace(10));
  // A round without wind never pushes anything.
  const still = new Wind();
  still.start(0, 9);
  for (let frame = 0; frame < 20 * 72; frame++) still.update(STEP, true);
  assert.equal(still.push, 0);
});

test("the wind: marmots stay longer, so that one that comes out in a gust is still there in the calm; the address sets the push", () => {
  STAGES.forEach((stage, index) => {
    const { dwell } = setupOf(WIND, index).tuning;
    assert.deepEqual(dwell, stage.tuning.dwell.map((seconds) => seconds * NIGHTS.wind.dwell));
  });
  // A blob thrown at a near burrow flies about half a second, at a far one about a second.
  assert.ok(Math.abs(windDrift(2, 1) - 1) < 1e-12);
  assert.equal(windDrift(0, 1), 0);
  assert.ok(windDrift(windStrength(0), 0.5) < 0.2, "at the foot of the hill a gust moves slime less than a marmot is wide");
  const hard = tunedNights((name) => (name === "vent" ? 4.6 : null));
  assert.deepEqual(hard.wind.strength.map((push) => Math.round(push * 100) / 100), [2.6, 3.6, 4.6], "the last round's push, the others in step");
  assert.deepEqual(tunedNights((name) => (name === "vent" ? 99 : null)).wind.strength[2], 6, "within bounds");
});

// ---------------------------------------------------------------- 5. the shy ones

test("the shy ones: each peeks over the edge of its burrow, where slime cannot reach it yet, then comes out", () => {
  const round = roundOf(SHY, 1, 31);
  const peeking = new Map();
  let peeks = 0;
  let leaps = 0;
  const events = play(round, (now, at) => {
    for (const event of now) {
      if (event.type === "pop" && event.shy) peeking.set(event.burrow, at);
      if (event.type === "leap") {
        const since = at - peeking.get(event.burrow);
        // The time to come up to the edge, then the peek itself, a little more or less for each.
        assert.ok(since > NIGHTS.shy.peek * 0.8 && since < NIGHTS.shy.peek * 1.2 + ROUND.rise, `it peeked ${since.toFixed(2)} s`);
        peeking.delete(event.burrow);
        leaps++;
      }
    }
    for (const burrow of peeking.keys()) {
      const marmot = round.marmots[burrow];
      assert.ok(marmot.out <= NIGHTS.shy.out + 1e-9 && NIGHTS.shy.out < 0.5);
      assert.equal(round.hittable(burrow), false, "a marmot that peeks cannot be hit");
      assert.equal(round.hit(burrow), 0);
      peeks++;
    }
  });
  const out = pops(events);
  const shy = out.filter((event) => event.shy);
  assert.ok(shy.length >= out.length * 0.8, `${shy.length} of ${out.length} marmots peek first`);
  assert.ok(out.filter((event) => event.golden).every((event) => !event.shy), "the golden marmot does not peek: it is in a hurry");
  assert.equal(leaps, shy.length, "every one that peeked came out");
  assert.ok(peeks > 72);
  assert.equal(round.hits, 0);
  // Nobody was hit: each went back down, once; whoever was out when the time was up is nobody's miss.
  assert.ok(round.escaped <= out.length && round.escaped >= out.length - STAGES[1].tuning.most, `${round.escaped} of ${out.length} went back down untouched`);
});

test("the shy ones: once out they stay a little less, they were seen coming; no peek asked, no shy night", () => {
  STAGES.forEach((stage, index) => {
    const { dwell, peek, peekOut } = setupOf(SHY, index).tuning;
    assert.deepEqual([peek, peekOut], [NIGHTS.shy.peek, NIGHTS.shy.out]);
    assert.deepEqual(dwell, stage.tuning.dwell.map((seconds) => seconds * NIGHTS.shy.dwell));
    // What a marmot gives to see it and hit it: more than in a plain night, the peek included.
    assert.ok(dwell[1] + peek > stage.tuning.dwell[1]);
  });
  assert.equal(tunedNights((name) => (name === "timides" ? 2 : null)).shy.peek, 2);
});

// ---------------------------------------------------------------- 6. the colours

test("the colours: most marmots ask for one of the three pots' colours, and the colour asked for is worth ten glows more", () => {
  assert.deepEqual(NIGHTS.wish.colors, [POTS[0].color, POTS[1].color, THIRD_POT.color], "the colours asked for are the ones on the bench");
  assert.equal(THIRD_POT.color, THIRD_COLOR);
  const round = roundOf(WISH, 1, 52);
  const given = { granted: 0, other: 0, plain: 0 };
  const asked = new Set();
  let turn = 0;
  const events = play(round, () => {
    round.marmots.forEach((marmot, burrow) => {
      if (!round.hittable(burrow)) return;
      const worth = marmot.golden ? round.tuning.goldenPoints : BURROWS[burrow].points;
      if (marmot.wish < 0) {
        // It asks for nothing: any colour is what its burrow is worth.
        assert.equal(round.hit(burrow, turn++ % 3), worth);
        assert.equal(round.struck.granted, false);
        given.plain++;
        return;
      }
      asked.add(marmot.wish);
      // One in two is given its colour, the other the next colour round.
      const right = turn++ % 2 === 0;
      const color = right ? marmot.wish : (marmot.wish + 1) % 3;
      const points = round.hit(burrow, color);
      assert.equal(points, worth + (right ? NIGHTS.wish.points : 0), right ? "its colour: ten more" : "another colour is still a marmot hit, for all it is worth");
      assert.deepEqual([round.struck.granted, marmot.granted, marmot.dyed], [right, right, color]);
      given[right ? "granted" : "other"]++;
    });
  });
  const out = pops(events);
  const wishing = out.filter((event) => event.wish !== undefined);
  assert.ok(wishing.length > out.length * 0.45 && wishing.length < out.length * 0.9, `${wishing.length} of ${out.length} marmots ask for a colour`);
  assert.ok(wishing.every((event) => NIGHTS.wish.colors.includes(event.wish) && !event.golden), "one of the three, and never the golden marmot");
  assert.deepEqual([...asked].sort(), [0, 1, 2], "each of the three colours is asked for");
  assert.ok(given.granted >= 4 && given.other >= 4 && given.plain >= 2);
  assert.equal(round.escaped, 0, "every marmot was hit, whatever the colour: none was missed for a wrong one");
});

test("the colours: slime whose colour is not said is a hit like any other, and a wish is never a demand", () => {
  const round = roundOf(WISH, 0, 8);
  let hits = 0;
  play(round, () => {
    round.marmots.forEach((marmot, burrow) => {
      if (!round.hittable(burrow)) return;
      assert.equal(round.hit(burrow), marmot.golden ? round.tuning.goldenPoints : BURROWS[burrow].points);
      assert.equal(round.struck.granted, false);
      hits++;
    });
  });
  assert.ok(hits > 8);
  assert.equal(round.escaped, 0);
  assert.deepEqual(setupOf(WISH, 0).tuning.dwell, STAGES[0].tuning.dwell.map((seconds) => seconds * NIGHTS.wish.dwell), "time to dip a hand in the right pot");
});

// ---------------------------------------------------------------- 7. the night of the Doyenne

test("the Doyenne's night: the golden marmot comes more often, and there is only ever one of her", () => {
  STAGES.forEach((stage, index) => {
    const { goldenChance, goldenAlone, farewell } = setupOf(ELDER, index).tuning;
    assert.ok(goldenChance > stage.tuning.goldenChance && goldenChance <= NIGHTS.elder.most, `round ${index + 1}: ${goldenChance}`);
    assert.equal(goldenAlone, true);
    assert.equal(farewell, index === STAGES.length - 1 ? NIGHTS.elder.bows : 0, "her farewell closes the night, not its first rounds");
  });
  let golden = 0;
  let plain = 0;
  for (const seed of [1, 2, 3, 4]) {
    const round = roundOf(ELDER, 1, seed);
    const events = play(round, () => assert.ok(round.marmots.filter((marmot) => marmot.golden && marmot.phase !== "hidden").length <= 1, "never two golden marmots out together"));
    golden += pops(events).filter((event) => event.golden).length;
    const other = new MarmotRound(BURROWS);
    other.start(seed, STAGES[1]);
    plain += pops(play(other)).filter((event) => event.golden).length;
  }
  assert.ok(golden > plain * 1.5, `${golden} golden marmots in four rounds of her night against ${plain} in plain ones`);
});

test("the Doyenne's farewell: once the last round's time is up she comes out three times, a row further up each time, and waits", () => {
  const round = roundOf(ELDER, 2, 64);
  const rows = [...new Set(BURROWS.map((burrow) => burrow.points))].sort((a, b) => a - b);
  const bows = [];
  let spared = 0;
  let waited = 0;
  let ended = -1;
  const events = play(round, (now, at) => {
    for (const event of now) {
      if (event.type === "pop" && event.bow) {
        bows.push(event);
        assert.equal(round.left, 0, "the round's time is up when she comes");
        assert.equal(round.out, 1, "everyone else has gone home: she is alone on the hill");
      }
      if (event.type === "end") ended = at;
    }
    if (round.left > 0) return;
    spared += round.marmots.filter((marmot) => marmot.spared && marmot.phase !== "hidden").length;
    const elder = round.marmots.findIndex((marmot) => marmot.bow > 0 && marmot.phase === "out");
    if (elder < 0) return;
    // She waits: four seconds go by, the round holds for her, and then she is hit.
    assert.equal(round.waiting, true);
    assert.deepEqual([round.marmots[elder].golden, round.marmots[elder].patient], [true, true]);
    if (++waited % (4 * 72) !== 0) return;
    const before = round.score;
    assert.equal(round.hit(elder, 1), ROUND.goldenPoints);
    assert.equal(round.score, before + ROUND.goldenPoints);
    assert.deepEqual([round.struck.bow, round.struck.last, round.struck.golden], [bows.length, bows.length === NIGHTS.elder.bows, true]);
  });
  assert.deepEqual(bows.map((event) => event.bow), [1, 2, 3]);
  assert.deepEqual(bows.map((event) => BURROWS[event.burrow].points), rows, "the foot of the hill, its side, its ridge");
  assert.ok(bows.every((event) => event.golden));
  assert.equal(round.bows, 3);
  assert.ok(waited >= 3 * 4 * 72, "she waited as long as it took, three times");
  assert.ok(ended > NIGHT.seconds + 12, `the night ends after her last farewell, not at the clock: ${ended.toFixed(1)} s`);
  assert.equal(events.filter((event) => event.type === "end").length, 1);
  // Whoever was out when the time was up went home without being counted a miss.
  const escapes = events.filter((event) => event.type === "escape" && event.at > NIGHT.seconds + ROUND.countdown);
  assert.equal(escapes.length, 0);
  assert.ok(spared >= 0);
});

test("the Doyenne's farewell cannot be failed: left alone she is still there, and each of hers is a marmot hit", () => {
  const round = roundOf(ELDER, 2, 5);
  // Nobody throws for two minutes past the round's time.
  for (let frame = 0; frame < (ROUND.countdown + NIGHT.seconds + 120) * 72; frame++) round.update(STEP);
  assert.equal(round.phase, "playing", "the night waits with her");
  const elder = round.marmots.findIndex((marmot) => marmot.bow === 1);
  assert.ok(elder >= 0 && round.hittable(elder) && round.waiting);
  const escaped = round.escaped;
  const hits = round.hits;
  play(round, () => round.marmots.forEach((marmot, burrow) => { if (marmot.bow > 0 && round.hittable(burrow)) round.hit(burrow); }));
  assert.equal(round.hits, hits + 3, "her three farewells count as three marmots hit");
  assert.equal(round.escaped, escaped, "and nothing of them as a miss");
  // A night with nothing else hit still has its marmots counted as before: her farewell only adds.
  assert.ok(moonsFor(round.hits, round.hits + round.escaped) >= moonsFor(hits, hits + escaped));
  // The address can take her farewell away, or lengthen it.
  assert.equal(setupOf(ELDER, 2, tunedNights((name) => (name === "doyenne" ? 0 : null))).tuning.farewell, 0);
  assert.equal(setupOf(ELDER, 2, tunedNights((name) => (name === "doyenne" ? 9 : null))).tuning.farewell, 5);
  const none = roundOf(ELDER, 2, 5, tunedNights((name) => (name === "doyenne" ? 0 : null)));
  const events = play(none);
  assert.ok(!pops(events).some((event) => event.bow), "without a farewell the round ends at the clock");
  assert.ok(Math.abs(events.at(-1).at - (ROUND.countdown + NIGHT.seconds)) < 0.1);
});

// ---------------------------------------------------------------- a trial night, and the third pot

test("a trial night is asked by its number, one to seven, and by nothing else", () => {
  assert.deepEqual(["1", "2", "7", " 3 "].map((asked) => trialNight(asked)), [0, 1, 6, 2]);
  for (const asked of [null, undefined, "", "0", "8", "-1", "2.5", "deux", "3e", "1e0", "NaN"]) assert.equal(trialNight(asked), null, `"${asked}"`);
  assert.equal(trialNight("3", 2), null, "not past the season's last night");
});

test("the address changes one number a night, within bounds, and leaves the rest as it is", () => {
  assert.deepEqual(tunedNights(() => null), NIGHTS);
  assert.deepEqual(tunedNights(() => Number.NaN), NIGHTS, "a word that is not a number changes nothing");
  const tuned = tunedNights((name) => ({ jumelles: 0.5, brume: 2, vent: -3, timides: 9, couleurs: 0.2, doyenne: 2.4 })[name] ?? null);
  assert.deepEqual([tuned.twins.share, tuned.mist.density, tuned.shy.peek, tuned.wish.share, tuned.elder.bows], [0.5, 1, 3, 0.2, 2]);
  assert.deepEqual(tuned.wind.strength, [0, 0, 0]);
  assert.deepEqual(NIGHTS.wind.strength, [1.3, 1.8, 2.3], "and the season's own settings are not written over");
});

test("the third pot stands between the two others, nearer and smaller, clear of them and of the slingshot", () => {
  assert.equal(THIRD_POT.x, 0, "in the middle: either hand reaches it");
  assert.ok(THIRD_POT.radius < POT_RADIUS && THIRD_POT.radius >= 0.09, "smaller than the two it joins, still wider than a small fist");
  assert.ok(THIRD_POT.z > POTS[0].z && THIRD_POT.z < -0.2, "nearer than the others, and not at the very edge of the bench");
  for (const pot of POTS) {
    const apart = Math.hypot(pot.x - THIRD_POT.x, pot.z - THIRD_POT.z);
    const bowls = POT_GIRTH * (POT_RADIUS + THIRD_POT.radius);
    assert.ok(apart > bowls + 0.008, `its bowl does not touch the pot at ${pot.x}: ${apart.toFixed(3)} m for ${bowls.toFixed(3)} m of bowls`);
    // The slime itself: a hand in one pot is not in the other.
    assert.ok(apart > POT_RADIUS + THIRD_POT.radius + 0.05);
  }
  // The slingshot's ball hangs further, and its handles are on its sides.
  const ball = FORK.z + FORK.pouch[2];
  assert.ok(THIRD_POT.z - POT_GIRTH * THIRD_POT.radius > ball + FORK.ball + 0.05, "the ball at rest is clear of its bowl");
});

test("in the night class the third colour is no answer: slime of it is neither right nor wrong, and nothing is counted", () => {
  const lesson = new Lesson(BURROWS.length);
  const open = classBurrows(BURROWS);
  lesson.start(MATHS.find((rule) => rule.id === "pair-impair"), 7, { open, apart: sightPairs(BURROWS, open) });
  let burrow = -1;
  for (let frame = 0; frame < 30 * 72 && burrow < 0; frame++) {
    lesson.update(STEP);
    burrow = lesson.marmots.findIndex((_, index) => lesson.hittable(index));
  }
  assert.ok(burrow >= 0, "a young marmot waits with its placard");
  const pupil = lesson.marmots[burrow];
  const was = pupil.phase;
  // A hand that was full of the third pot's slime when the lesson began.
  assert.equal(lesson.answer(burrow, THIRD_COLOR), null);
  assert.deepEqual([pupil.wrong, pupil.no, pupil.phase, lesson.done.length], [0, 0, was, 0], "it still waits, and shook its head at nothing");
  assert.equal(lesson.answer(burrow, pupil.card.answer).right, true, "the right pot's colour answers it as if nothing had been thrown");
  assert.deepEqual(lesson.done.map((outcome) => outcome.wrong), [0], "right at the first throw");
});
