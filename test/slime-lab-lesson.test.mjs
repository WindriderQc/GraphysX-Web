// Slime et Marmottes: a lesson of the night class. The rules of maths, the placards a lesson deals,
// who is out with which placard and what a colour means, and the notebook the device keeps.
// No browser, no headset.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BURROWS } from "../src/slime-lab/field.ts";
import {
  ADJUST, LESSON, LEVELS, Lesson, MATHS, NOTEBOOK_VERSION, Notebook, POT_NAMES, classBurrows, dealLesson, potsLine, rulesFor, sightPairs,
} from "../src/slime-lab/lesson.ts";

const STEP = 1 / 72;
const rule = (id) => MATHS.find((one) => one.id === id);
const every = (one) => [...one.cards[0], ...one.cards[1]];

/** Let time pass; returns the events, in order. */
function run(lesson, seconds) {
  const events = [];
  for (let time = 0; time < seconds; time += STEP) events.push(...lesson.update(STEP));
  return events;
}
/** Let time pass until a marmot can be answered; returns its burrow. */
function nextPupil(lesson, limit = 30) {
  for (let time = 0; time < limit; time += STEP) {
    lesson.update(STEP);
    const burrow = lesson.marmots.findIndex((_, index) => lesson.hittable(index));
    if (burrow >= 0) return burrow;
  }
  assert.fail("no marmot came out");
}
/** Play a lesson to its end, answering each placard as `wrongFor(card, outcomes so far)` says: that many wrong colours first. */
function play(lesson, wrongFor = () => 0) {
  const events = [];
  for (let guard = 0; guard < 200 && lesson.phase === "playing"; guard++) {
    for (let time = 0; time < 30 && lesson.phase === "playing"; time += STEP) {
      events.push(...lesson.update(STEP));
      const burrow = lesson.marmots.findIndex((_, index) => lesson.hittable(index));
      if (burrow < 0) continue;
      const card = lesson.marmots[burrow].card;
      for (let wrong = wrongFor(card, lesson.done); wrong > 0; wrong--) assert.equal(lesson.answer(burrow, 1 - card.answer).right, false);
      assert.equal(lesson.answer(burrow, card.answer).right, true);
      break;
    }
  }
  return events;
}

test("the rules of maths: three for the small ones, four for the big ones, each pot with its meaning", () => {
  assert.deepEqual(LEVELS.map((level) => level.ages), ["5 à 7 ans", "8 à 10 ans"]);
  assert.deepEqual(rulesFor(0).map((one) => one.id), ["points-5", "chiffres-5", "addition-10"], "dots first, then digits, then sums");
  assert.deepEqual(rulesFor(1).map((one) => one.id), ["pair-impair", "multiplication", "multiple-3", "demi"]);
  assert.equal(new Set(MATHS.map((one) => one.id)).size, MATHS.length);
  assert.deepEqual(POT_NAMES, ["Vert", "Rose"]);
  assert.equal(potsLine(rule("pair-impair")), "Vert : pair · Rose : impair", "the line of the design");
  assert.equal(potsLine(rule("demi")), "Vert : plus petit que ½ · Rose : plus grand que ½");
  for (const one of MATHS) {
    assert.equal(one.subject, "maths");
    assert.ok(one.title.endsWith("?"), `${one.id} asks a question`);
    assert.notEqual(one.meaning[0], one.meaning[1]);
    for (const answer of [0, 1]) {
      assert.ok(one.cards[answer].length >= 4, `${one.id} has placards for pot ${answer}`);
      for (const card of one.cards[answer]) assert.equal(card.answer, answer, `${one.id} "${card.text}" is filed under its own pot`);
    }
    const texts = every(one).map((card) => card.text);
    assert.equal(new Set(texts).size, texts.length, `${one.id} never says the same thing under two pots, nor twice`);
  }
});

test("no placard has two answers, and each is answered as arithmetic says", () => {
  // Each rule is checked here against its own arithmetic, written again from the design's words.
  for (const card of every(rule("points-5"))) {
    assert.equal(card.face.kind, "dots");
    const { count } = card.face;
    assert.ok(Number.isInteger(count) && count >= 1 && count <= 9 && count !== 5, `${count} dots: never 5 itself, never more than can be counted`);
    assert.equal(card.answer, count < 5 ? 0 : 1);
    assert.equal(card.text.length, count);
  }
  assert.deepEqual(every(rule("points-5")).map((card) => card.face.count), [1, 2, 3, 4, 6, 7, 8, 9]);

  for (const card of every(rule("chiffres-5"))) {
    assert.equal(card.face.kind, "number");
    assert.notEqual(card.face.value, 5, "never 5 itself");
    assert.equal(card.answer, card.face.value < 5 ? 0 : 1);
  }
  assert.deepEqual(every(rule("chiffres-5")).map((card) => card.face.value), [0, 1, 2, 3, 4, 6, 7, 8, 9, 10]);

  for (const card of every(rule("addition-10"))) {
    const { kind, a, sign, b, shown } = card.face;
    assert.deepEqual([kind, sign], ["operation", "+"]);
    assert.ok(a >= 1 && b >= 1 && a + b <= 10, `${card.text}: a sum up to 10`);
    assert.equal(card.answer, shown === a + b ? 0 : 1, `${card.text}: true is green`);
    assert.equal(card.text, `${a} + ${b} = ${shown}`);
    assert.equal(card.stem, `${a} + ${b}`);
    // A wrong result a child could believe: one or two off, within the numbers they know.
    if (card.answer === 1) {
      assert.ok(Math.abs(shown - (a + b)) <= 2, `${card.text}: close to the right result`);
      assert.ok(shown > Math.max(a, b) && shown <= 10, `${card.text}: neither smaller than what was added nor above 10`);
    }
  }
  assert.equal(rule("addition-10").cards[0].length, 45, "every sum of two numbers up to 10");

  for (const card of every(rule("pair-impair"))) {
    const { value } = card.face;
    assert.ok(value >= 1 && value <= 100);
    assert.equal(card.answer, value % 2 === 0 ? 0 : 1);
  }
  assert.deepEqual(rule("pair-impair").cards.map((side) => side.length), [50, 50], "up to 100");

  for (const card of every(rule("multiplication"))) {
    const { kind, a, sign, b, shown } = card.face;
    assert.deepEqual([kind, sign], ["operation", "×"]);
    assert.ok(a >= 2 && a <= 9 && b >= 2 && b <= 9, `${card.text}: the tables from 2 to 9`);
    assert.equal(card.answer, shown === a * b ? 0 : 1);
    if (card.answer === 1) {
      const off = Math.abs(shown - a * b);
      const neighbour = [a * (b - 1), a * (b + 1), (a - 1) * b, (a + 1) * b].includes(shown);
      assert.ok(neighbour || off === 1 || (off === 10 && a * b >= 20), `${card.text}: a neighbour's result, one off, or ten off a big product`);
      assert.ok(shown > Math.max(a, b), `${card.text}: never smaller than what was multiplied`);
      assert.ok(off <= 10, `${card.text}: nothing absurd`);
    }
  }
  assert.equal(rule("multiplication").cards[0].length, 64);
  assert.ok(rule("multiplication").cards[0].some((card) => card.text === "6 × 7 = 42"), "the design's own example");
  assert.ok(rule("multiplication").cards[1].some((card) => card.text === "6 × 7 = 48"));

  for (const card of every(rule("multiple-3"))) {
    assert.ok(card.face.value >= 3 && card.face.value <= 60);
    assert.equal(card.answer, card.face.value % 3 === 0 ? 0 : 1);
  }

  for (const card of every(rule("demi"))) {
    const { kind, top, bottom } = card.face;
    assert.equal(kind, "fraction");
    assert.ok(top >= 1 && top < bottom && bottom <= 10, `${card.text}: a fraction below 1`);
    assert.notEqual(top * 2, bottom, `${card.text}: never worth a half`);
    assert.equal(card.answer, top / bottom < 0.5 ? 0 : 1);
  }
  assert.deepEqual(rule("demi").cards.map((side) => side.length), [13, 13]);
});

test("a lesson deals twelve placards, half for each pot, mixed, and the same for the same seed", () => {
  for (const one of MATHS) {
    assert.equal(LESSON[one.level].cards, 12);
    for (let seed = 1; seed <= 60; seed++) {
      const cards = dealLesson(one, seed);
      const label = `${one.id}, seed ${seed}`;
      assert.equal(cards.length, 12, label);
      assert.equal(cards.filter((card) => card.answer === 0).length, 6, `${label}: both pots are right as often`);
      for (const card of cards) assert.ok(one.cards[card.answer].includes(card), `${label}: a placard of the rule`);
      for (let index = 1; index < cards.length; index++) assert.notEqual(cards[index].text, cards[index - 1].text, `${label}: never the same placard twice running`);
      for (let index = 3; index < cards.length; index++) {
        assert.ok(new Set(cards.slice(index - 3, index + 1).map((card) => card.answer)).size > 1, `${label}: never the same pot four times running`);
      }
      // What is shown twice is shown twice only when the rule is too small to do otherwise.
      const stems = cards.map((card) => card.stem);
      const room = Math.min(new Set(one.cards[0].map((card) => card.stem)).size, 6) + Math.min(new Set(one.cards[1].map((card) => card.stem)).size, 6);
      assert.ok(new Set(stems).size >= room, `${label}: as varied as the rule allows`);
      assert.deepEqual(dealLesson(one, seed).map((card) => card.text), cards.map((card) => card.text), `${label}: the same seed deals the same lesson`);
    }
    assert.notDeepEqual(dealLesson(one, 1).map((card) => card.text), dealLesson(one, 2).map((card) => card.text), `${one.id}: another seed, another lesson`);
  }
  // A sum or a product is not shown both right and wrong in one lesson.
  for (const id of ["addition-10", "multiplication"]) {
    for (let seed = 1; seed <= 60; seed++) {
      const stems = dealLesson(rule(id), seed).map((card) => card.stem);
      assert.equal(new Set(stems).size, 12, `${id}, seed ${seed}`);
    }
  }
  // The dots rule has eight placards for twelve places: each is seen once before any comes again.
  for (let seed = 1; seed <= 60; seed++) {
    const counts = new Map();
    for (const card of dealLesson(rule("points-5"), seed)) counts.set(card.text, (counts.get(card.text) ?? 0) + 1);
    assert.equal(counts.size, 8, `seed ${seed}: all eight are seen`);
    assert.ok([...counts.values()].every((count) => count <= 2), `seed ${seed}: none three times`);
  }
  assert.equal(dealLesson(rule("demi"), 3, 5).length, 5, "a lesson can be dealt shorter");
  assert.equal(dealLesson(rule("demi"), 3, 5).filter((card) => card.answer === 0).length, 3, "an odd one gives the extra placard to the first pot");
});

test("a lesson uses the near and the side burrows only, and keeps two placards apart in the player's sight", () => {
  const open = classBurrows(BURROWS);
  assert.deepEqual(open, [0, 1, 2, 3, 4], "not the far row");
  for (const burrow of open) {
    const away = Math.hypot(BURROWS[burrow].x, BURROWS[burrow].z);
    assert.ok(away >= 2.6 && away <= 4.95, `burrow ${burrow} is ${away.toFixed(2)} m away: where a placard can be read`);
  }
  for (const burrow of [5, 6]) assert.ok(Math.hypot(BURROWS[burrow].x, BURROWS[burrow].z) > 7, "the far row is too far to read");
  assert.deepEqual(classBurrows([{ points: 10 }, { points: 10 }]), [0, 1], "a hill with one row uses it");
  assert.deepEqual(classBurrows([{ points: 30 }, { points: 10 }, { points: 20 }, { points: 40 }]), [1, 2]);

  // On the lab's hill each side burrow stands almost behind a near one.
  assert.deepEqual(sightPairs(BURROWS, open), [[0, 3], [2, 4]]);
  assert.deepEqual(sightPairs(BURROWS, open, 3), [], "a narrower placard hides nothing");
  assert.deepEqual(sightPairs(BURROWS, [0, 1, 2]), []);
});

test("one marmot at a time, then two; each waits with its placard, and the right colour answers it", () => {
  const lesson = new Lesson(BURROWS.length);
  const open = classBurrows(BURROWS);
  const apart = sightPairs(BURROWS, open);
  assert.equal(lesson.phase, "idle");
  assert.deepEqual(lesson.update(1), [], "nothing happens before a lesson");
  assert.equal(lesson.answer(0, 0), null);

  assert.equal(lesson.start(rule("pair-impair"), 7, { open, apart }), true);
  assert.equal(lesson.start(rule("demi"), 8), false, "a lesson being played is not started over");
  assert.deepEqual([lesson.phase, lesson.rule.id, lesson.tuning.wait, lesson.tuning.pair], ["playing", "pair-impair", 4, 4]);
  assert.deepEqual(lesson.ahead.map((card) => card.text), dealLesson(rule("pair-impair"), 7).map((card) => card.text), "the placards the seed deals");

  // The rule is read first: nobody comes out during the introduction.
  const early = run(lesson, LESSON[1].intro - 0.1);
  assert.deepEqual(early, []);
  assert.equal(lesson.out, 0);
  const popped = run(lesson, 0.15);
  assert.deepEqual(popped.map((event) => event.type), ["pop"]);
  const first = popped[0].burrow;
  assert.ok(open.includes(first));
  assert.equal(popped[0].card.text, dealLesson(rule("pair-impair"), 7)[0].text);
  assert.equal(lesson.marmots[first].card, popped[0].card, "it holds its placard");
  assert.equal(lesson.hittable(first), false, "not before it is half out");

  const seen = [];
  const together = [];
  for (let answered = 0; answered < 12; answered++) {
    const burrow = nextPupil(lesson);
    const pupil = lesson.marmots[burrow];
    assert.ok(open.includes(burrow), "only the near and side burrows");
    assert.equal(pupil.golden, false);
    together.push(lesson.out);
    // While it waits, no other marmot comes before the lesson allows two.
    run(lesson, 1.5);
    assert.ok(lesson.out <= (answered >= 4 ? 2 : 1), `placard ${answered + 1}: ${lesson.out} out`);
    const waiting = lesson.marmots.flatMap((one, index) => (one.phase === "hidden" ? [] : [index]));
    for (const [one, other] of apart) assert.ok(!(waiting.includes(one) && waiting.includes(other)), "never two placards one behind the other");
    const card = pupil.card;
    seen.push(card.text);
    const reply = lesson.answer(burrow, card.answer);
    assert.deepEqual(reply, { right: true, card, wrong: 0, hint: null });
    assert.equal(pupil.phase, "stunned", "it celebrates where it was answered");
    assert.equal(lesson.hittable(burrow), false, "a placard is answered once");
    assert.equal(lesson.answer(burrow, card.answer), null);
    assert.equal(lesson.done.length, answered + 1);
  }
  assert.ok(together.slice(0, 4).every((count) => count === 1), "one at a time at first");
  assert.equal(lesson.phase, "playing", "the last marmot is still celebrating");
  const closing = run(lesson, 3);
  assert.deepEqual(closing.filter((event) => event.type === "end"), [{ type: "end", short: false }]);
  assert.deepEqual([lesson.phase, lesson.out, lesson.short], ["over", 0, false]);
  assert.equal(seen.length, 12);
  assert.deepEqual(lesson.update(1), [], "and nothing more happens");

  const summary = lesson.summary;
  assert.deepEqual([summary.answered, summary.cards, summary.first, summary.second, summary.helped, summary.short], [12, 12, 12, 0, 0, false]);
  assert.deepEqual(summary.sorted.map((side) => side.length), [6, 6], "what was sorted, by pot");
  assert.ok(summary.sorted[0].every((card) => card.face.value % 2 === 0) && summary.sorted[1].every((card) => card.face.value % 2 === 1));
});

test("two marmots do wait together in the second part of a lesson", () => {
  const lesson = new Lesson(BURROWS.length);
  lesson.start(rule("multiple-3"), 11, { open: classBurrows(BURROWS) });
  assert.equal(lesson.tuning.pair, 4);
  const most = [0, 0];
  for (let time = 0; time < 120 && lesson.phase === "playing"; time += STEP) {
    lesson.update(STEP);
    // Marmots waiting for an answer, those that are celebrating theirs left aside.
    const waiting = lesson.marmots.filter((pupil) => pupil.card && pupil.phase !== "hidden" && pupil.phase !== "stunned");
    const part = lesson.done.length < 4 ? 0 : 1;
    most[part] = Math.max(most[part], waiting.length);
    const texts = waiting.map((pupil) => pupil.card.text);
    assert.equal(new Set(texts).size, texts.length, "never the same placard at two burrows");
    // A slow player: each marmot is answered near the end of its wait, so the next one has time to come.
    const burrow = lesson.marmots.findIndex((pupil, index) => lesson.hittable(index) && pupil.timer < 1.5);
    if (burrow >= 0) assert.ok(lesson.answer(burrow, lesson.marmots[burrow].card.answer).right);
  }
  assert.equal(lesson.done.length, 12);
  assert.deepEqual(most, [1, 2], "one at a time for the first four placards, two after that");
});

test("a wrong colour takes nothing away: a second try, then the right pot is shown", () => {
  const lesson = new Lesson(BURROWS.length);
  lesson.start(rule("chiffres-5"), 3, { open: classBurrows(BURROWS) });
  assert.equal(lesson.tuning.wait, 6, "the small ones are given longer");
  const burrow = nextPupil(lesson);
  const pupil = lesson.marmots[burrow];
  const card = pupil.card;
  const wrong = 1 - card.answer;
  run(lesson, 2);
  const before = pupil.timer;

  for (const color of [2, 3, 4, -1, 0.5, NaN]) assert.equal(lesson.answer(burrow, color), null, `slime of colour ${color} means nothing here`);
  assert.deepEqual([pupil.wrong, lesson.done.length], [0, 0]);

  assert.deepEqual(lesson.answer(burrow, wrong), { right: false, card, wrong: 1, hint: null }, "the first wrong colour shows nothing yet");
  assert.deepEqual([pupil.phase, pupil.wrong, pupil.no], ["out", 1, LESSON[0].no], "it shakes its head and stays");
  assert.ok(pupil.timer > before && pupil.timer === LESSON[0].wait, "and waits again, as long as the first time");
  assert.deepEqual(lesson.pulse, [false, false]);
  assert.equal(lesson.hittable(burrow), true, "the second try can come at once");
  assert.deepEqual([lesson.done.length, lesson.unanswered], [0, 0], "nothing is counted against the player");

  run(lesson, 1.2);
  assert.equal(pupil.no, 0, "the head shake is over");
  const hinted = lesson.answer(burrow, wrong);
  assert.deepEqual(hinted, { right: false, card, wrong: 2, hint: card.answer }, "the second wrong colour shows the right pot");
  assert.deepEqual(lesson.pulse, card.answer === 0 ? [true, false] : [false, true]);
  run(lesson, 3);
  assert.deepEqual(lesson.pulse, card.answer === 0 ? [true, false] : [false, true], "the pot stays shown while the marmot waits");
  assert.equal(lesson.answer(burrow, wrong).wrong, 3, "a third wrong colour changes nothing more");

  assert.deepEqual(lesson.answer(burrow, card.answer), { right: true, card, wrong: 3, hint: null });
  assert.deepEqual(lesson.pulse, [false, false], "the pot stops once the placard is answered");
  assert.deepEqual(lesson.done, [{ card, wrong: 3, again: false }]);
  const summary = lesson.summary;
  assert.deepEqual([summary.answered, summary.first, summary.second, summary.helped], [1, 0, 0, 1]);
});

test("a missed placard comes back sooner, once, and the lesson stays twelve placards long", () => {
  const lesson = new Lesson(BURROWS.length);
  lesson.start(rule("multiplication"), 5, { open: classBurrows(BURROWS) });
  const dealt = lesson.ahead.map((card) => card.text);
  // The third placard is missed once; every other is answered at once, the third's return included.
  const missed = dealt[2];
  let met = 0;
  play(lesson, (card) => (card.text === missed && met++ === 0 ? 1 : 0));
  const texts = lesson.done.map((outcome) => outcome.card.text);
  assert.equal(texts.length, 12, "still twelve placards");
  assert.deepEqual(texts.slice(0, 3), dealt.slice(0, 3));
  assert.equal(texts.filter((text) => text === missed).length, 2, "the missed one was shown again");
  const back = texts.lastIndexOf(missed);
  assert.ok(back - 2 >= 2 && back - 2 <= 4, `it came back after a few others (placard ${back + 1}), not at the end of the lesson`);
  assert.deepEqual(lesson.done[2], { card: lesson.done[2].card, wrong: 1, again: false });
  assert.deepEqual(lesson.done[back], { card: lesson.done[2].card, wrong: 0, again: true });
  assert.ok(!texts.includes(dealt[11]), "it took the place of the last placard not shown yet");
  assert.deepEqual([lesson.summary.first, lesson.summary.second, lesson.summary.helped], [11, 1, 0]);

  // Missed again when it returns: it does not come back a third time.
  lesson.start(rule("multiplication"), 5, { open: classBurrows(BURROWS) });
  play(lesson, (card) => (card.text === missed ? 2 : 0));
  const again = lesson.done.map((outcome) => outcome.card.text);
  assert.equal(again.length, 12);
  assert.equal(again.filter((text) => text === missed).length, 2);
  assert.deepEqual([lesson.summary.first, lesson.summary.second, lesson.summary.helped], [10, 0, 2]);

  // Every placard missed: the lesson is still twelve long and ends.
  lesson.start(rule("pair-impair"), 9, { open: classBurrows(BURROWS) });
  const events = play(lesson, () => 1);
  assert.equal(lesson.done.length, 12);
  assert.deepEqual(events.filter((event) => event.type === "end"), [{ type: "end", short: false }]);
  assert.ok(lesson.done.filter((outcome) => outcome.again).length >= 4, "the missed ones came back");
  assert.equal(lesson.summary.first, 0);
  assert.equal(lesson.summary.second, 12, "each at its second throw");

  // Missed on the very last placard: there is no room left, it does not come back.
  lesson.start(rule("pair-impair"), 9, { open: classBurrows(BURROWS) });
  play(lesson, (_, done) => (done.length === 11 ? 1 : 0));
  assert.equal(lesson.done.length, 12);
  assert.equal(lesson.done.filter((outcome) => outcome.again).length, 0);
});

test("there is no clock: a marmot nobody answers goes back down and brings its placard back", () => {
  const lesson = new Lesson(BURROWS.length);
  lesson.start(rule("points-5"), 21, { open: classBurrows(BURROWS) });
  const dealt = lesson.ahead.map((card) => card.text);
  const first = nextPupil(lesson);
  const card = lesson.marmots[first].card;
  assert.equal(card.text, dealt[0]);
  // The design's six seconds, give or take: it is still there after five, gone after eight.
  lesson.threw();
  run(lesson, 5);
  assert.equal(lesson.marmots[first].phase, "out");
  let events = [];
  for (let time = 0; time < 3 && !events.length; time += STEP) events = lesson.update(STEP);
  assert.deepEqual(events, [{ type: "leave", burrow: first, card }]);
  assert.deepEqual([lesson.unanswered, lesson.done.length, lesson.phase], [1, 0, "playing"], "nothing is counted as answered, nothing as wrong");
  assert.equal(lesson.ahead.length, 12, "the placard is back among those to come");
  assert.equal(lesson.ahead[2], card, "after two others");

  // The next marmot comes from another burrow, with the next placard.
  const second = nextPupil(lesson);
  assert.notEqual(second, first, "not straight back out of the same burrow");
  assert.equal(lesson.marmots[second].card.text, dealt[1]);

  // A marmot on its way down can still be answered, and a wrong colour brings it back up.
  lesson.threw();
  for (let time = 0; time < 10 && lesson.marmots[second].phase !== "sinking"; time += STEP) lesson.update(STEP);
  assert.equal(lesson.marmots[second].phase, "sinking");
  assert.equal(lesson.hittable(second), true);
  const held = lesson.marmots[second].card;
  assert.equal(lesson.answer(second, 1 - held.answer).right, false);
  assert.equal(lesson.marmots[second].phase, "rising");
  run(lesson, 0.5);
  assert.equal(lesson.marmots[second].phase, "out");
  assert.equal(lesson.answer(second, held.answer).right, true);

  // The lesson goes on to its end whatever was left unanswered on the way.
  play(lesson);
  assert.deepEqual([lesson.phase, lesson.done.length, lesson.short], ["over", 12, false]);
  assert.equal(lesson.done.filter((outcome) => outcome.card === card).length, 1, "the placard that left was answered later");
  assert.deepEqual(lesson.done.find((outcome) => outcome.card === card), { card, wrong: 0, again: false }, "and leaving was not a miss");
});

test("a lesson can be left: by the player, or by a minute without a throw", () => {
  const lesson = new Lesson(BURROWS.length);
  assert.equal(lesson.leave(), false, "nothing to leave");
  lesson.start(rule("demi"), 4, { open: classBurrows(BURROWS) });
  for (let answered = 0; answered < 3; answered++) {
    const burrow = nextPupil(lesson);
    lesson.answer(burrow, lesson.marmots[burrow].card.answer);
  }
  const burrow = nextPupil(lesson);
  assert.equal(lesson.leave(), true);
  assert.deepEqual(lesson.update(STEP), [{ type: "end", short: true }]);
  assert.deepEqual([lesson.phase, lesson.short, lesson.marmots[burrow].phase], ["over", true, "sinking"]);
  assert.equal(lesson.answer(burrow, 0), null, "nothing is answered after the end");
  run(lesson, 2);
  assert.equal(lesson.out, 0, "the marmots finish going back down");
  assert.deepEqual([lesson.summary.answered, lesson.summary.cards, lesson.summary.short], [3, 12, true]);
  assert.equal(lesson.leave(), false);

  // Nobody throws: the marmots come and go for a minute, then the lesson ends by itself.
  assert.equal(lesson.start(rule("demi"), 4, { open: classBurrows(BURROWS) }), true, "another lesson can start after one that was left");
  assert.deepEqual([lesson.done.length, lesson.short, lesson.unanswered], [0, false, 0]);
  const quiet = run(lesson, LESSON[1].quiet - 1);
  assert.equal(lesson.phase, "playing");
  assert.ok(quiet.filter((event) => event.type === "leave").length >= 5, "marmots came out and went back meanwhile");
  assert.equal(lesson.ahead.length + lesson.marmots.filter((pupil) => pupil.card).length, 12, "no placard was lost");
  assert.deepEqual(run(lesson, 1.1).filter((event) => event.type === "end"), [{ type: "end", short: true }]);
  assert.equal(lesson.short, true);

  // A throw, at anything, says the player is still there.
  lesson.start(rule("demi"), 4, { open: classBurrows(BURROWS) });
  for (let minute = 0; minute < 3; minute++) {
    run(lesson, LESSON[1].quiet - 2);
    lesson.threw();
    assert.equal(lesson.quiet, 0);
  }
  assert.equal(lesson.phase, "playing");
});

test("a seeded lesson replays exactly; a setup holds for its lesson only", () => {
  const trace = (seed) => {
    const lesson = new Lesson(BURROWS.length);
    lesson.start(rule("addition-10"), seed, { open: classBurrows(BURROWS), apart: sightPairs(BURROWS, classBurrows(BURROWS)) });
    return play(lesson, (card) => (card.face.shown % 3 === 0 ? 1 : 0)).map((event) => (event.type === "end" ? "end" : `${event.type} ${event.burrow} ${event.card.text}`));
  };
  assert.deepEqual(trace(42), trace(42));
  assert.notDeepEqual(trace(42), trace(43));

  const lesson = new Lesson(BURROWS.length);
  lesson.start(rule("pair-impair"), 1, { open: [1], tuning: { cards: 4, wait: 2, pair: 99 } });
  assert.deepEqual([lesson.open, lesson.tuning.cards, lesson.tuning.wait, lesson.tuning.no], [[1], 4, 2, LESSON[1].no]);
  const events = play(lesson);
  assert.ok(events.filter((event) => event.type === "pop").every((event) => event.burrow === 1), "a single burrow is used again and again");
  assert.equal(lesson.done.length, 4);
  lesson.start(rule("pair-impair"), 1);
  assert.deepEqual([lesson.open.length, lesson.tuning.cards, lesson.tuning.wait], [BURROWS.length, 12, 4], "the next lesson starts from the level's settings");
});

test("the notebook: the level is asked once, each level goes through its rules, and it is kept", () => {
  const notebook = new Notebook();
  assert.deepEqual([notebook.level, notebook.next], [null, null], "a new notebook has no level: the page asks");
  notebook.choose(0);
  assert.equal(notebook.next.id, "points-5");

  const lessonOf = (one, wrongFor = () => 0) => {
    const lesson = new Lesson(BURROWS.length);
    lesson.start(one, 17, { open: classBurrows(BURROWS) });
    play(lesson, wrongFor);
    return lesson.summary;
  };
  // Two placards need a second throw each time: lessons that count, and that move nothing.
  const twoMissed = (card, done) => (done.length === 0 || done.length === 5 ? 1 : 0);
  const order = [];
  for (let turn = 0; turn < 4; turn++) {
    order.push(notebook.next.id);
    assert.equal(notebook.finish(lessonOf(notebook.next, twoMissed)), 0);
  }
  assert.deepEqual(order, ["points-5", "chiffres-5", "addition-10", "points-5"], "dots, digits, sums, and round again");
  assert.deepEqual([notebook.level, notebook.finished, notebook.strong, notebook.weak], [0, [4, 0], 0, 0]);

  // A lesson that was left is not a lesson finished.
  const left = new Lesson(BURROWS.length);
  left.start(notebook.next, 2);
  left.leave();
  left.update(STEP);
  assert.equal(notebook.finish(left.summary), 0);
  assert.deepEqual(notebook.finished, [4, 0]);
  assert.equal(notebook.next.id, "chiffres-5", "the same rule is offered again");

  // Kept on the device, and read back as it was.
  const text = notebook.write();
  assert.deepEqual(JSON.parse(text), { v: NOTEBOOK_VERSION, level: 0, finished: [4, 0], strong: 0, weak: 0 });
  const back = Notebook.read(text);
  assert.deepEqual([back.level, back.finished, back.strong, back.weak, back.next.id], [0, [4, 0], 0, 0, "chiffres-5"]);
  assert.equal(back.write(), text);
});

test("the notebook reads whatever the device holds", () => {
  const fresh = (notebook) => assert.deepEqual([notebook.level, notebook.finished, notebook.strong, notebook.weak], [null, [0, 0], 0, 0]);
  for (const nothing of [null, undefined, "", "pas du JSON", "12", "null", "[]", '"grand"', "{}", JSON.stringify({ v: 2, level: 1, finished: [3, 3] }), JSON.stringify({ level: 1 })]) {
    fresh(Notebook.read(nothing));
  }
  // Damaged: what can be read is kept, the rest is as new.
  const torn = Notebook.read(JSON.stringify({ v: 1, level: 1, finished: [2, "beaucoup"], strong: -4, weak: 1.5 }));
  assert.deepEqual([torn.level, torn.finished, torn.strong, torn.weak], [1, [2, 0], 0, 0]);
  assert.equal(torn.next.id, "pair-impair");
  const odd = Notebook.read(JSON.stringify({ v: 1, level: 7, finished: "trois", strong: 99, weak: 99 }));
  assert.deepEqual([odd.level, odd.finished], [null, [0, 0]], "a level that does not exist is asked again");
  assert.deepEqual([odd.strong, odd.weak], [ADJUST.up - 1, ADJUST.down - 1], "a count is never read as already enough to move the level");
  const half = Notebook.read(JSON.stringify({ v: 1, level: 0, finished: [5] }));
  assert.deepEqual([half.level, half.finished, half.next.id], [0, [5, 0], "addition-10"]);
});

test("the level follows the answers: three strong lessons take a small one up, two weak ones bring a big one down", () => {
  const summaryOf = (one, first, answered = 12, short = false) => ({ rule: one, answered, cards: 12, first, second: answered - first, helped: 0, short, sorted: [[], []] });
  assert.deepEqual([ADJUST.up, ADJUST.down], [3, 2]);

  const small = new Notebook();
  small.choose(0);
  assert.equal(small.finish(summaryOf(small.next, 12)), 0);
  assert.equal(small.finish(summaryOf(small.next, 11)), 0, "one placard at the second throw is still a strong lesson");
  assert.equal(small.strong, 2);
  assert.equal(small.finish(summaryOf(small.next, 10)), 0, "two are not: the count starts again");
  assert.equal(small.strong, 0);
  assert.equal(small.finish(summaryOf(small.next, 12)), 0);
  assert.equal(small.finish(summaryOf(small.next, 12, 7, true)), 0, "a lesson that was left neither counts nor breaks the run");
  assert.equal(small.strong, 1);
  assert.equal(small.finish(summaryOf(small.next, 12)), 0);
  assert.equal(small.finish(summaryOf(small.next, 11)), 1, "the third strong lesson in a row: up");
  assert.deepEqual([small.level, small.strong, small.weak, small.next.id], [1, 0, 0, "pair-impair"], "the big ones' first rule comes next");
  assert.deepEqual(small.finished, [6, 0]);

  // A big one never goes higher, however well it goes.
  for (let turn = 0; turn < 6; turn++) assert.equal(small.finish(summaryOf(small.next, 12)), 0);
  assert.equal(small.level, 1);

  const big = new Notebook();
  big.choose(1);
  assert.equal(big.finish(summaryOf(big.next, 5)), 0, "fewer than half at once: a weak lesson");
  assert.equal(big.finish(summaryOf(big.next, 6)), 0, "half is not weak");
  assert.equal(big.weak, 0);
  assert.equal(big.finish(summaryOf(big.next, 3)), 0);
  assert.equal(big.finish(summaryOf(big.next, 0)), -1, "the second weak lesson in a row: down");
  assert.deepEqual([big.level, big.weak, big.next.id], [0, 0, "points-5"]);
  // A small one never goes lower.
  for (let turn = 0; turn < 4; turn++) assert.equal(big.finish(summaryOf(big.next, 0)), 0);
  assert.equal(big.level, 0);

  // A lesson of another level than the notebook's counts for nothing.
  const other = new Notebook();
  other.choose(0);
  assert.equal(other.finish(summaryOf(rule("demi"), 12)), 0);
  assert.deepEqual(other.finished, [0, 0]);

  // Choosing the level again forgets the run.
  other.finish(summaryOf(other.next, 12));
  other.choose(0);
  assert.equal(other.strong, 0);
});
