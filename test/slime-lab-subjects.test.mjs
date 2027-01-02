// Slime et Marmottes: the four subjects of the night class. The lists of sciences, English and
// French as lesson.ts reads them, the lessons they deal, a notebook a subject, the stars a lesson
// lights and what the parent's page says of it. No browser, no headset: whether a word can be read
// on its placard from 4.9 m, and whether the headset's browser draws the pictures in colour, is for
// the headset to say.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Constellations, STARS, figureFor } from "../src/slime-lab/constellations.ts";
import { BURROWS } from "../src/slime-lab/field.ts";
import { LESSON, Lesson, MATHS, Notebook, SUBJECTS, classBurrows, dealLesson, listRules, potsLine, rulesFor, sightPairs, subjectRules } from "../src/slime-lab/lesson.ts";
import { LISTS, LIST_LINE, listLines, listText } from "../src/slime-lab/lists.ts";
import { RECAP_TITLE, parentRecap } from "../src/slime-lab/recap.ts";

const STEP = 1 / 72;
/** Every rule of the class, as school.ts makes them. */
const LISTED = listRules(LISTS, listLines);
const RULES = [...MATHS, ...LISTED];
const FIGURES = RULES.map((rule) => figureFor(rule.id, rule.cards[0].length + rule.cards[1].length));
const rule = (id) => RULES.find((one) => one.id === id);
const every = (one) => [...one.cards[0], ...one.cards[1]];
/** Nothing the parent's page says of a child is a mark, a count of mistakes or a word for one. */
const GENTLE = /faux|fausse|erreur|faute|raté|échec|échou|perdu|mauvais|\d\s*\/\s*\d|%|\bnote\b|\bpoints?\b|moyenne|retard|difficult|faible/i;

/** Play a lesson to its end: each placard is given `wrongFor(card)` wrong colours first. `heard` is told every right answer. */
function play(lesson, wrongFor, heard) {
  for (let guard = 0; guard < 200 && lesson.phase === "playing"; guard++) {
    for (let time = 0; time < 30 && lesson.phase === "playing"; time += STEP) {
      lesson.update(STEP);
      const burrow = lesson.marmots.findIndex((_, index) => lesson.hittable(index));
      if (burrow < 0) continue;
      const card = lesson.marmots[burrow].card;
      for (let wrong = wrongFor(card); wrong > 0; wrong--) assert.equal(lesson.answer(burrow, 1 - card.answer).right, false);
      assert.equal(lesson.answer(burrow, card.answer).right, true);
      heard(card, lesson.done[lesson.done.length - 1]);
      break;
    }
  }
  // The last marmot goes back down, and the lesson says it is over.
  for (let time = 0; time < 5; time += STEP) lesson.update(STEP);
}

test("four subjects, in the order their lanterns hang, each with rules for the small ones and for the big ones", () => {
  assert.deepEqual(SUBJECTS.map((subject) => subject.key), ["maths", "sciences", "anglais", "francais"]);
  assert.deepEqual(SUBJECTS.map((subject) => subject.name), ["Maths", "Sciences", "Anglais", "Français"]);
  assert.deepEqual(SUBJECTS.map((subject) => subject.word), ["maths", "sciences", "anglais", "français"], "as the banner names them, after the class's name");
  assert.deepEqual(subjectRules("maths", RULES), [...MATHS], "maths is what it was");
  assert.deepEqual(subjectRules("sciences", RULES).map((one) => one.id), ["vivant", "flotte", "mammifere-oiseau", "solide-liquide", "aimant"]);
  assert.deepEqual(subjectRules("anglais", RULES).map((one) => one.id), ["image-mot", "animal-nourriture", "traduction"]);
  assert.deepEqual(subjectRules("francais", RULES).map((one) => one.id), ["le-la", "nom-verbe", "masculin-feminin"]);
  for (const { key } of SUBJECTS) {
    for (const level of [0, 1]) assert.ok(rulesFor(level, subjectRules(key, RULES)).length >= 1, `${key} has a lesson at level ${level}`);
  }
  assert.equal(new Set(RULES.map((one) => one.id)).size, 18, "eighteen rules, each with a name of its own: the sky and the address know them by it");
});

test("a list becomes a rule: its question, its pots, and a placard for each of its entries", () => {
  assert.equal(LISTED.length, LISTS.length);
  LISTS.forEach((list, index) => {
    const one = LISTED[index];
    assert.deepEqual([one.id, one.subject, one.level, one.title, one.meaning], [list.key, list.subject, list.level, list.title, list.meaning]);
    assert.equal(potsLine(one), `Vert : ${list.meaning[0]} · Rose : ${list.meaning[1]}`);
    for (const pot of [0, 1]) {
      assert.equal(one.cards[pot].length, list.entries[pot].length);
      list.entries[pot].forEach((entry, place) => {
        const card = one.cards[pot][place];
        assert.deepEqual([card.answer, card.key, card.stem, card.text], [pot, entry.key, entry.word, listText(list, entry)], `${list.key}: ${entry.key}`);
        if (list.show === "pair") assert.deepEqual(card.face, { kind: "pair", top: entry.word, bottom: entry.second });
        else if (list.show === "image") assert.deepEqual(card.face, { kind: "picture", emoji: entry.emoji, lines: listLines(entry.word) });
        else assert.deepEqual(card.face, { kind: "word", lines: listLines(entry.word) });
        if ("lines" in card.face) assert.ok(card.face.lines.every((line) => line.length <= LIST_LINE), `${list.key}: "${entry.word}" fits its placard's lines`);
      });
    }
    // What the sky knows a placard by is its own within its rule, and so is what the slab writes of it.
    for (const name of ["key", "text"]) assert.equal(new Set(every(one).map((card) => card[name])).size, every(one).length, `${list.key}: no two placards share a ${name}`);
    for (const card of every(one)) assert.ok(card.key.length > 0 && card.key.length <= 64, `${list.key}: "${card.key}" is a name the sky can keep`);
  });
  // A placard of maths is known by what it says.
  for (const one of MATHS) for (const card of every(one)) assert.equal(card.key, card.text);
  // Without a way to cut words, each is one line; and a list of a subject the class does not teach is left out.
  assert.deepEqual(listRules(LISTS).find((one) => one.id === "flotte").cards[0].find((card) => card.key === "balle de tennis").face.lines, ["balle de tennis"]);
  assert.deepEqual(listRules([{ ...LISTS[0], subject: "histoire" }]), []);
});

test("a lesson by list deals twelve placards, half for each pot, and shows a word once", () => {
  for (const one of LISTED) {
    for (let seed = 1; seed <= 60; seed++) {
      const cards = dealLesson(one, seed);
      const label = `${one.id}, seed ${seed}`;
      assert.equal(cards.length, LESSON[one.level].cards, label);
      assert.equal(cards.filter((card) => card.answer === 0).length, 6, `${label}: both pots are right as often`);
      for (let index = 3; index < cards.length; index++) {
        assert.ok(new Set(cards.slice(index - 3, index + 1).map((card) => card.answer)).size > 1, `${label}: never the same pot four times running`);
      }
      // Twenty words a pot: none comes twice, and a word set against two pictures or two translations
      // is shown against one of them only, so that a lesson never answers itself.
      assert.equal(new Set(cards.map((card) => card.stem)).size, 12, `${label}: twelve different words`);
      assert.deepEqual(dealLesson(one, seed).map((card) => card.key), cards.map((card) => card.key), `${label}: the same seed deals the same lesson`);
    }
  }
  // The lesson of maths the smoke replays is what it was before the class had other subjects.
  assert.deepEqual(dealLesson(rule("points-5"), 7).map((card) => card.text), ["••••", "•••••••", "••", "•••••••••", "•••••••", "•", "•••••••••", "••••••", "•••", "••••", "•", "••••••••"]);
});

test("each subject has its notebook: the level is its own, and so is the rule that comes next", () => {
  const books = Object.fromEntries(SUBJECTS.map(({ key }) => [key, new Notebook(subjectRules(key, RULES))]));
  for (const book of Object.values(books)) assert.equal(book.next, null, "no level yet: the class asks");
  for (const book of Object.values(books)) book.choose(0);
  assert.deepEqual(Object.values(books).map((book) => book.next.id), ["points-5", "vivant", "image-mot", "le-la"]);

  // A lesson of sciences moves sciences on, and nothing else.
  const lesson = new Lesson(BURROWS.length);
  const open = classBurrows(BURROWS);
  lesson.start(books.sciences.next, 3, { open, apart: sightPairs(BURROWS, open) });
  play(lesson, () => 1, () => {});
  assert.deepEqual([lesson.phase, lesson.summary.answered, lesson.summary.rule.id], ["over", 12, "vivant"]);
  assert.equal(books.sciences.finish(lesson.summary), 0);
  assert.deepEqual(Object.values(books).map((book) => book.next.id), ["points-5", "flotte", "image-mot", "le-la"]);
  // Two rules for the small ones in sciences: the third lesson is the first rule again. One in English: always the same, with other placards.
  books.sciences.finished[0] = 2;
  assert.equal(books.sciences.next.id, "vivant");
  books.anglais.finished[0] = 5;
  assert.equal(books.anglais.next.id, "image-mot");
  // The level of a subject moves by itself, as it does in maths, and leaves the others where they are.
  books.francais.choose(1);
  assert.deepEqual(Object.values(books).map((book) => book.level), [0, 0, 0, 1]);
  assert.equal(books.francais.next.id, "nom-verbe");
  // Each is kept and read back with its own subject's rules.
  const back = Notebook.read(books.sciences.write(), subjectRules("sciences", RULES));
  assert.deepEqual([back.level, back.finished, back.next.id], [0, [2, 0], "vivant"]);
});

test("right at the first throw twice running lights a star, which is kept and told to the parent", () => {
  const sky = new Constellations(FIGURES);
  assert.deepEqual([sky.room(), sky.lit()], [210, 0], "two small rules of maths hold eight and ten stars, every other rule twelve");
  const vivant = rule("vivant");
  const lesson = new Lesson(BURROWS.length);
  const open = classBurrows(BURROWS);
  const setup = { open, apart: sightPairs(BURROWS, open) };
  const lit = [];
  const heard = (card, outcome) => {
    const star = sky.answer(vivant.id, card.key, outcome.wrong === 0);
    if (star) lit.push(star);
  };

  // A first lesson, every placard right at once: nothing is lit yet, once is not twice.
  lesson.start(vivant, 7, setup);
  const first = lesson.ahead.map((card) => card.key);
  play(lesson, () => 0, heard);
  sky.finish(vivant.id);
  assert.deepEqual([lesson.summary.answered, lesson.summary.first, lit.length, sky.lit()], [12, 12, 0, 0]);

  // The same lesson again (the same seed): one placard is missed first. It comes back sooner, in the
  // place of one not shown yet: ten placards are right at once for the second time, and light their star.
  const missed = first[4];
  lesson.start(vivant, 7, setup);
  assert.deepEqual(lesson.ahead.map((card) => card.key), first);
  play(lesson, (card) => Number(card.key === missed && !lesson.done.some((outcome) => outcome.card === card)), heard);
  sky.finish(vivant.id);
  assert.ok(lit.every((star) => star.rule === "vivant" && star.placard !== missed));
  // The placard that was missed came back in the lesson, was right that time, and starts again from one.
  assert.deepEqual(sky.mark("vivant", missed), { seen: 3, missed: 1, run: 1 });
  assert.deepEqual([lesson.done.length, lit.length], [12, 10]);
  assert.deepEqual(lit.map((star) => star.unit), lit.map((_, index) => index), "stars light in the constellation's order");
  assert.equal(sky.lit("vivant"), lit.length);

  // Kept on the device, found again after the page is loaded again.
  const back = Constellations.read(sky.write(), FIGURES);
  assert.deepEqual([back.lit(), back.lit("vivant"), back.known("vivant")], [lit.length, lit.length, lit.map((star) => star.placard)]);

  // And told to the parent: the rule, its stars, nothing to go over (one miss is not "often").
  const recap = parentRecap(SUBJECTS, RULES, back.recap());
  assert.deepEqual([recap.empty, recap.groups.map((group) => group.name)], [false, ["Sciences"]]);
  const [line] = recap.groups[0].rules;
  assert.deepEqual([line.rule, line.title, line.review], ["vivant", "Vivant ou non vivant ?", ""]);
  assert.equal(line.examples, "« 🐱 chat » : vivant · « ⚽ ballon » : non vivant", "one placard of each pot: what the rule looks like");
  assert.equal(line.played, "2 leçons terminées · 24 pancartes rangées");
  assert.equal(line.stars, "10 étoiles allumées sur 12");
  assert.equal(recap.total, "1 règle jouée · 10 étoiles allumées dans le ciel");
});

test("the parent's page: the rules played, the stars lit, what to go over together, and no word against the child", () => {
  assert.equal(RECAP_TITLE, "Pour le parent");
  const empty = parentRecap(SUBJECTS, RULES, new Constellations(FIGURES).recap());
  assert.deepEqual([empty.empty, empty.groups, empty.total], [true, [], ""]);
  assert.equal(empty.intro, "La classe de la nuit n’a pas encore été ouverte sur cet appareil.");
  assert.equal(empty.note, "Tout reste sur cet appareil : aucun compte, aucun envoi, aucun nom.");

  const sky = new Constellations(FIGURES);
  // Maths: a product missed three times and never right twice running since, one missed once, one known.
  for (const first of [false, false, true, false]) sky.answer("multiplication", "6 × 7 = 48", first);
  sky.answer("multiplication", "8 × 7 = 54", false);
  for (let turn = 0; turn < 2; turn++) sky.answer("multiplication", "3 × 3 = 9", true);
  // English: a word under the wrong picture, missed twice; a placard the list no longer has, missed twice too.
  for (let turn = 0; turn < 2; turn++) sky.answer("image-mot", "cat=dog", false);
  for (let turn = 0; turn < 2; turn++) sky.answer("image-mot", "ox=cow", false);
  // French: a lesson played through, every noun right at once, twice.
  for (const card of every(rule("le-la")).slice(0, 12)) for (let turn = 0; turn < 2; turn++) sky.answer("le-la", card.key, true);
  sky.finish("le-la");
  sky.finish("le-la");

  const recap = parentRecap(SUBJECTS, RULES, sky.recap());
  assert.deepEqual(recap.groups.map((group) => [group.subject, group.name, group.rules.map((line) => line.rule)]), [
    ["maths", "Maths", ["multiplication"]],
    ["anglais", "Anglais", ["image-mot"]],
    ["francais", "Français", ["le-la"]],
  ], "the subjects that were played, in the class's order");
  const [[product], [match], [noun]] = recap.groups.map((group) => group.rules);
  assert.deepEqual(product, {
    rule: "multiplication",
    title: "Vrai ou faux ?",
    examples: "« 2 × 2 = 4 » : vrai · « 2 × 2 = 6 » : faux",
    played: "Leçon commencée · 7 pancartes rangées",
    stars: "1 étoile allumée sur 12",
    review: "À revoir ensemble : « 6 × 7 = 48 »",
  }, "what is missed more than once is worth going over; once is not");
  assert.equal(match.examples, "« 🐱 cat » : oui · « 🐶 cat » : non");
  assert.equal(match.review, "À revoir ensemble : « 🐶 cat »", "a placard is told as it was shown; one the list no longer has is left out");
  assert.deepEqual([noun.played, noun.stars, noun.review], ["2 leçons terminées · 24 pancartes rangées", "12 étoiles allumées sur 12", ""]);
  assert.equal(recap.total, "3 règles jouées · 13 étoiles allumées dans le ciel");
  assert.equal(recap.intro, "Ce que la classe de la nuit a vu passer sur cet appareil.");

  // Its own words are never against the child. A rule's own question and pots are shown as they are ("Vrai ou faux ?").
  const own = [RECAP_TITLE, recap.intro, recap.total, recap.note, empty.intro, ...recap.groups.flatMap((group) => group.rules.flatMap((line) => [line.played, line.stars, line.review.split(" : ")[0]]))];
  for (const words of own) assert.doesNotMatch(words, GENTLE, words);
  assert.match(recap.note, /aucun compte, aucun envoi, aucun nom/);

  // A rule the class no longer has is not told; a sky with nothing in it is the empty page.
  assert.deepEqual(parentRecap(SUBJECTS, RULES, [{ rule: "histoire", lessons: 3, answered: 36, stars: 4, room: 12, review: [] }]).groups, []);
  // Every rule can be told, whatever was played.
  const full = new Constellations(FIGURES);
  for (const one of RULES) full.answer(one.id, every(one)[0].key, true);
  const told = parentRecap(SUBJECTS, RULES, full.recap());
  assert.equal(told.groups.reduce((sum, group) => sum + group.rules.length, 0), 18);
  assert.equal(told.total, "18 règles jouées · 0 étoile allumée dans le ciel");
  assert.equal(STARS.missed, 2, "missed at the first throw twice: that is when a placard is named");
});
