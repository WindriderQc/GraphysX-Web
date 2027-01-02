// Slime et Marmottes: the sky of what is known. A placard answered right at the first throw twice
// running lights a star of its rule's constellation; nothing ever goes out; the device keeps it;
// the parent's page tells it; and every star has its place in the sky, clear of the moon.
// No browser, no headset.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  Constellations, MOON_WAY, STARS, STARS_VERSION, STAR_SKY, figureFor, figureShape, skyAngle, skyDirection, starLayout,
} from "../src/slime-lab/constellations.ts";
import { LISTS } from "../src/slime-lab/lists.ts";
import { SKY, moonDirection } from "../src/slime-lab/sky.ts";

const near = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} is not within ${tolerance} of ${expected}`);
const FIGURES = [figureFor("vivant", 40), figureFor("le-la", 40), figureFor("points", 8)];
const sky = () => new Constellations(FIGURES);
/** The sky of the game as it will be: seven rules of maths made by the code (placards counted by hand here), then the lists. */
const GAME = [
  ...[["points-5", 8], ["chiffres-5", 10], ["addition-10", 45], ["pair-impair", 100], ["multiplication", 64], ["multiple-3", 58], ["demi", 20]].map(([key, placards]) => figureFor(key, placards)),
  ...LISTS.map((rule) => figureFor(rule.key, rule.entries[0].length + rule.entries[1].length)),
];

test("a placard right at the first throw twice running lights a star", () => {
  assert.deepEqual([STARS.run, STARS.most], [2, 12], "twice running; twelve stars a constellation");
  const stars = sky();
  assert.deepEqual([stars.lit(), stars.lit("vivant"), stars.room("vivant"), stars.room()], [0, 0, 12, 32], "a dark sky");
  assert.equal(stars.answer("vivant", "chat", true), null, "once is not yet a star");
  assert.deepEqual(stars.mark("vivant", "chat"), { seen: 1, missed: 0, run: 1 });
  assert.deepEqual(stars.answer("vivant", "chat", true), { rule: "vivant", unit: 0, placard: "chat" }, "twice running: its star comes on");
  assert.deepEqual([stars.lit("vivant"), stars.lit(), stars.known("vivant")], [1, 1, ["chat"]]);

  // "Running": a wrong colour in between and the count starts again.
  assert.equal(stars.answer("vivant", "roche", true), null);
  assert.equal(stars.answer("vivant", "roche", false), null);
  assert.deepEqual(stars.mark("vivant", "roche"), { seen: 2, missed: 1, run: 0 });
  assert.equal(stars.answer("vivant", "roche", true), null, "once again");
  assert.deepEqual(stars.answer("vivant", "roche", true), { rule: "vivant", unit: 1, placard: "roche" }, "the second star stands beside the first");

  // Other placards answered in between do not break a placard's run: it is its own.
  assert.equal(stars.answer("vivant", "robot", true), null);
  assert.equal(stars.answer("vivant", "lapin", false), null);
  assert.deepEqual(stars.answer("vivant", "robot", true)?.unit, 2);
  // And each rule has its own constellation.
  assert.equal(stars.answer("le-la", "chat", true), null, "the same word in another rule starts from nothing");
  assert.deepEqual(stars.answer("le-la", "chat", true), { rule: "le-la", unit: 0, placard: "chat" });
  assert.deepEqual([stars.lit("vivant"), stars.lit("le-la"), stars.lit("points"), stars.lit()], [3, 1, 0, 4]);
});

test("nothing ever goes out, and a placard has one star", () => {
  const stars = sky();
  stars.answer("vivant", "chat", true);
  stars.answer("vivant", "chat", true);
  // Missed afterwards, again and again: the star stays.
  for (let miss = 0; miss < 5; miss++) assert.equal(stars.answer("vivant", "chat", false), null);
  assert.deepEqual([stars.lit("vivant"), stars.known("vivant")], [1, ["chat"]]);
  assert.deepEqual(stars.mark("vivant", "chat"), { seen: 7, missed: 5, run: 0 }, "what is missed is remembered, for the parent's page");
  // Known again later: no second star for the same placard.
  assert.equal(stars.answer("vivant", "chat", true), null);
  assert.equal(stars.answer("vivant", "chat", true), null);
  assert.equal(stars.answer("vivant", "chat", true), null);
  assert.deepEqual([stars.lit("vivant"), stars.known("vivant"), stars.mark("vivant", "chat").run], [1, ["chat"], STARS.run]);
  // Whatever is answered, in any order, the count of stars never goes down.
  let lit = stars.lit();
  let state = 7;
  for (let turn = 0; turn < 600; turn++) {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    stars.answer(FIGURES[state % 3].key, `p${(state >>> 8) % 15}`, (state >>> 16) % 3 > 0);
    assert.ok(stars.lit() >= lit, "a star went out");
    lit = stars.lit();
  }
  assert.ok(lit > 10, `${lit} stars after 600 answers`);
});

test("a constellation holds as many stars as it has, and what is known beyond them is still known", () => {
  assert.deepEqual([figureFor("a", 40), figureFor("b", 8), figureFor("c", 0), figureFor("d", 12.9)], [{ key: "a", stars: 12 }, { key: "b", stars: 8 }, { key: "c", stars: 1 }, { key: "d", stars: 12 }], "one star a placard, up to twelve");
  const stars = sky();
  const twice = (rule, placard) => {
    stars.answer(rule, placard, true);
    return stars.answer(rule, placard, true);
  };
  for (let placard = 0; placard < 8; placard++) assert.deepEqual(twice("points", `p${placard}`), { rule: "points", unit: placard, placard: `p${placard}` }, "stars come on in order");
  assert.equal(twice("points", "p8"), null, "a full constellation takes no more stars");
  assert.deepEqual([stars.lit("points"), stars.room("points"), stars.known("points").length], [8, 8, 9], "but the placard is known all the same");
  // Nothing that does not exist lights anything, or is remembered.
  for (const [rule, placard, first] of [["maths", "7", true], ["", "7", true], ["vivant", "", true], ["vivant", 7, true], ["vivant", null, true], ["vivant", "x".repeat(65), true], ["vivant", "chat", 1], ["vivant", "chat", undefined]]) {
    assert.equal(stars.answer(rule, placard, first), null, `rule ${rule}, placard ${String(placard).slice(0, 8)}, first ${first}`);
    assert.equal(stars.answer(rule, placard, first), null);
  }
  assert.deepEqual([stars.lit("vivant"), stars.known("vivant"), stars.mark("vivant", "chat")], [0, [], { seen: 0, missed: 0, run: 0 }]);
  assert.deepEqual([stars.lit("maths"), stars.room("maths"), stars.known("maths")], [0, 0, []]);
  // Two figures with one key: the first is the constellation.
  const doubled = new Constellations([figureFor("a", 3), figureFor("a", 40), { key: "", stars: 4 }]);
  assert.deepEqual(doubled.figures, [{ key: "a", stars: 3 }]);
  // A mark handed out is a copy: changing it changes nothing.
  stars.answer("vivant", "chat", true);
  stars.mark("vivant", "chat").run = 9;
  assert.equal(stars.mark("vivant", "chat").run, 1);
});

test("the sky is written to the device and read back as it was", () => {
  const stars = sky();
  stars.answer("vivant", "chat", true);
  stars.answer("vivant", "chat", true);
  stars.answer("vivant", "roche", false);
  stars.answer("le-la", "dog=chat", true);
  stars.finish("vivant");
  stars.finish("maths");
  const text = stars.write();
  assert.deepEqual(JSON.parse(text), {
    v: STARS_VERSION,
    rules: {
      "vivant": { lessons: 1, known: ["chat"], marks: { chat: [2, 0, 2], roche: [1, 1, 0] } },
      "le-la": { lessons: 0, known: [], marks: { "dog=chat": [1, 0, 1] } },
    },
  }, "a version, and only the rules that were played");
  const back = Constellations.read(text, FIGURES);
  assert.equal(back.write(), text, "written again the same");
  assert.deepEqual([back.lit(), back.known("vivant"), back.mark("vivant", "roche"), back.mark("le-la", "dog=chat")], [1, ["chat"], { seen: 1, missed: 1, run: 0 }, { seen: 1, missed: 0, run: 1 }]);
  // It goes on from there: a run begun before the reload ends after it.
  assert.deepEqual(back.answer("le-la", "dog=chat", true), { rule: "le-la", unit: 0, placard: "dog=chat" });
  assert.deepEqual(back.answer("vivant", "chat", true), null, "and a star already lit is not lit twice");
  assert.equal(new Constellations(FIGURES).write(), JSON.stringify({ v: STARS_VERSION, rules: {} }), "a dark sky");
  // A placard called like a part of every object is a placard like any other.
  const odd = sky();
  for (const placard of ["__proto__", "constructor", "toString"]) {
    odd.answer("vivant", placard, true);
    assert.deepEqual(odd.answer("vivant", placard, true)?.placard, placard);
  }
  const again = Constellations.read(odd.write(), FIGURES);
  assert.deepEqual([again.known("vivant"), again.mark("vivant", "__proto__")], [["__proto__", "constructor", "toString"], { seen: 2, missed: 0, run: 2 }]);
  assert.equal(again.write(), odd.write());
});

test("whatever the device holds, a sky comes back that can be played", () => {
  const dark = (text, label) => {
    const stars = Constellations.read(text, FIGURES);
    assert.deepEqual([stars.lit(), stars.room(), stars.recap()], [0, 32, []], label);
    stars.answer("vivant", "chat", true);
    assert.equal(stars.answer("vivant", "chat", true)?.unit, 0, `${label}: and it lights`);
  };
  const one = { lessons: 2, known: ["chat"], marks: { chat: [2, 0, 2] } };
  // Nothing stored.
  dark(null, "nothing stored");
  dark(undefined, "no storage at all");
  dark("", "an empty value");
  // An older or a newer format, or no version at all.
  dark(JSON.stringify({ v: 0, rules: { vivant: one } }), "an older version");
  dark(JSON.stringify({ v: STARS_VERSION + 1, rules: { vivant: one } }), "a version from the future");
  dark(JSON.stringify({ rules: { vivant: one } }), "no version");
  dark(JSON.stringify({ v: String(STARS_VERSION), rules: { vivant: one } }), "a version that is not a number");
  // Not a sky.
  dark("{\"v\":1,\"rules\":{\"vivant\":{\"known\":[\"ch", "cut short");
  dark("salut", "not JSON");
  dark("null", "null");
  dark("42", "a number");
  dark("[]", "a list");
  dark(JSON.stringify({ v: STARS_VERSION }), "no rules");
  dark(JSON.stringify({ v: STARS_VERSION, rules: [one] }), "rules that are a list");
  dark(JSON.stringify({ v: STARS_VERSION, rules: "vivant" }), "rules that are a word");
  dark(JSON.stringify({ v: STARS_VERSION, rules: { vivant: null, "le-la": 12, points: "p0" } }), "rules that are not pages");
  dark(JSON.stringify({ v: STARS_VERSION, rules: { maths: one, toString: one } }), "rules this sky does not have");
  // The hill's own storage, found under the sky's name.
  dark(JSON.stringify({ v: 1, lit: ["0110", "", "b1"] }), "a hill");

  // Damaged: every star and every count that can still be read is kept.
  const worn = Constellations.read(JSON.stringify({
    v: STARS_VERSION,
    rules: {
      vivant: {
        lessons: -3,
        known: ["chat", 7, "chat", "", null, "roche", "x".repeat(65), ["lune"]],
        marks: { chat: [4, 1, 2], roche: [2, 9, 7], lune: [1, 0], robot: "3", auto: [1.5, 0, 0], clé: [3, -1, 0], train: [2, 1, 1, 8], ["y".repeat(65)]: [1, 0, 1] },
      },
      "le-la": { lessons: 2.5, known: "chat", marks: ["chat"] },
      points: { lessons: 4 },
    },
  }), FIGURES);
  assert.deepEqual(worn.known("vivant"), ["chat", "roche"], "stars that can be read, once each, in their order");
  assert.deepEqual(worn.mark("vivant", "chat"), { seen: 4, missed: 1, run: 2 });
  assert.deepEqual(worn.mark("vivant", "roche"), { seen: 2, missed: 2, run: 2 }, "counts that cannot be are brought back to what can");
  assert.deepEqual(worn.mark("vivant", "train"), { seen: 2, missed: 1, run: 1 }, "what comes after the three counts is passed over");
  for (const placard of ["lune", "robot", "auto", "clé", "y".repeat(65)]) assert.deepEqual(worn.mark("vivant", placard), { seen: 0, missed: 0, run: 0 }, `${placard.slice(0, 8)}: counts that mean nothing are left out`);
  assert.deepEqual([worn.known("le-la"), worn.lit("le-la"), worn.lit("vivant"), worn.lit()], [[], 0, 2, 2]);
  assert.deepEqual(worn.recap().map((rule) => [rule.rule, rule.lessons]), [["vivant", 0], ["points", 4]], "lessons that cannot be counted are none");
  // A star whose placard has no counts left, or is no longer in the lists, stays on.
  const orphan = Constellations.read(JSON.stringify({ v: STARS_VERSION, rules: { points: { known: ["a word since removed"] } } }), FIGURES);
  assert.deepEqual([orphan.lit("points"), orphan.mark("points", "a word since removed").seen], [1, 0]);
  assert.equal(orphan.answer("points", "a word since removed", true), null);
  assert.equal(orphan.answer("points", "a word since removed", true), null, "and is not lit a second time");
  assert.equal(orphan.lit("points"), 1);
  // More stars than a constellation holds, more than a rule can remember.
  const crowded = Constellations.read(JSON.stringify({ v: STARS_VERSION, rules: { points: { known: Array.from({ length: 5000 }, (_, index) => `p${index}`), marks: Object.fromEntries(Array.from({ length: 5000 }, (_, index) => [`p${index}`, [2, 0, 2]])) } } }), FIGURES);
  assert.deepEqual([crowded.lit("points"), crowded.known("points").length, crowded.recap()[0].answered], [8, 2000, 4000]);
  assert.equal(crowded.answer("points", "one more", true), null, "a rule that remembers all it can takes no more");
  assert.equal(crowded.mark("points", "one more").seen, 0);
});

test("the parent's page: the rules played, the stars lit, what to go over together", () => {
  const stars = sky();
  assert.deepEqual(stars.recap(), [], "nothing played, nothing to tell");
  const play = (rule, placard, ...firsts) => firsts.forEach((first) => stars.answer(rule, placard, first));
  // Played in another order than the sky's: the page keeps the sky's.
  play("le-la", "lune", true, true);
  stars.finish("le-la");
  play("vivant", "chat", true, true);
  play("vivant", "roche", false, true, false);
  play("vivant", "robot", false, false, false, true);
  play("vivant", "lapin", false);
  play("vivant", "champignon", false, false, true, true);
  play("vivant", "bébé", true, true, false, false);
  stars.finish("vivant");
  stars.finish("vivant");
  const recap = stars.recap();
  assert.deepEqual(recap.map((rule) => rule.rule), ["vivant", "le-la"], "in the sky's order, and only what was played");
  assert.deepEqual(recap[1], { rule: "le-la", lessons: 1, answered: 2, stars: 1, room: 12, known: 1, review: [] });
  const { review, ...counts } = recap[0];
  assert.deepEqual(counts, { rule: "vivant", lessons: 2, answered: 18, stars: 3, room: 12, known: 3 });
  // Missed at the first throw more than once and not known since: robot (3 of 4), then roche and bébé (2, the one seen less first).
  assert.deepEqual(review, [{ placard: "robot", missed: 3, seen: 4 }, { placard: "roche", missed: 2, seen: 3 }, { placard: "bébé", missed: 2, seen: 4 }]);
  // Missed once is not "often"; missed twice then right twice running is known now, and off the list.
  assert.ok(!review.some((one) => one.placard === "lapin" || one.placard === "champignon"));
  play("vivant", "robot", true);
  assert.equal(stars.recap()[0].review.length, 2, "robot is known now");
  // The page names a few placards, not a list of faults.
  for (let placard = 0; placard < 20; placard++) play("points", `p${placard}`, false, false);
  assert.equal(stars.recap().find((rule) => rule.rule === "points").review.length, STARS.named);
  assert.ok(STARS.named <= 5 && STARS.missed >= 2);
  // Read back from the device, it tells the same.
  assert.deepEqual(Constellations.read(stars.write(), FIGURES).recap(), stars.recap());
});

test("a constellation's shape: stars apart, joined in one piece, no line across another", () => {
  for (const figure of GAME) {
    const shape = figureShape(figure.key, figure.stars);
    assert.equal(shape.length, figure.stars, `${figure.key}: a place for every star`);
    assert.deepEqual(figureShape(figure.key, figure.stars), shape, `${figure.key}: the same shape every time`);
    shape.forEach((star, index) => {
      const label = `${figure.key}, star ${index}`;
      assert.ok(Math.hypot(star.x, star.y) <= 0.94 + 1e-9, `${label} is inside its constellation`);
      assert.ok(star.size >= 0.6 && star.size <= 1, `${label}: size ${star.size}`);
      // Joined to a star lit before it: whatever is lit is in one piece.
      assert.ok(index === 0 ? star.from === -1 : Number.isInteger(star.from) && star.from >= 0 && star.from < index, `${label} is joined to star ${star.from}`);
      for (let other = 0; other < index; other++) {
        const gap = Math.hypot(star.x - shape[other].x, star.y - shape[other].y);
        assert.ok(gap >= STAR_SKY.apart, `${label} is ${gap} from star ${other}`);
        if (index > 0) assert.ok(gap >= Math.hypot(star.x - shape[star.from].x, star.y - shape[star.from].y) - 1e-12, `${label} is joined to the nearest before it`);
      }
    });
    assert.equal(shape[0].size, 1, `${figure.key}: the first star is the brightest`);
    // No two lines cross.
    const line = (star) => [[star.x, star.y], [shape[star.from].x, shape[star.from].y]];
    const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    for (let one = 1; one < shape.length; one++) {
      for (let other = one + 1; other < shape.length; other++) {
        const [a, b] = line(shape[one]);
        const [c, d] = line(shape[other]);
        if ([a, b].some((end) => [c, d].some((meet) => end[0] === meet[0] && end[1] === meet[1]))) continue;
        assert.ok(!(side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0), `${figure.key}: the lines of stars ${one} and ${other} cross`);
      }
    }
  }
  // Each rule has its own shape, which does not depend on the other rules.
  const shapes = GAME.filter((figure) => figure.stars === 12).map((figure) => JSON.stringify(figureShape(figure.key, 12)));
  assert.equal(new Set(shapes).size, shapes.length, "no two constellations alike");
  assert.notDeepEqual(figureShape("vivant", 12, STAR_SKY.apart, 1), figureShape("vivant", 12), "another seed is another sky");
  assert.deepEqual(figureShape("vivant", 0), []);
  assert.equal(figureShape("vivant", 1).length, 1);
});

test("every constellation has its place in the sky, the same at every visit", () => {
  assert.deepEqual(MOON_WAY, { from: SKY.from, to: SKY.to, low: SKY.low, high: SKY.high }, "the moon's way the stars keep clear of is the one the moon takes");
  for (const [turn, rise] of [[0, 0], [30, 20], [-46, 7], [0, 36], [80, 56]]) {
    const direction = skyDirection(turn, rise);
    near(Math.hypot(...direction), 1, 1e-12, `a unit vector at ${turn}, ${rise}`);
    near((Math.atan2(direction[0], -direction[2]) * 180) / Math.PI, turn, 1e-9, "turn");
    near((Math.asin(direction[1]) * 180) / Math.PI, rise, 1e-9, "rise");
  }
  // The same frame as the moon's.
  near(skyAngle(skyDirection(SKY.from, SKY.low), moonDirection(0)), 0, 1e-6, "where the moon rises");
  near(skyAngle(skyDirection(0, SKY.high), moonDirection(0.5)), 0, 1e-6, "where the moon is highest");
  near(skyAngle(skyDirection(0, 0), skyDirection(90, 0)), 90, 1e-9, "degrees between two directions");

  const layout = starLayout(GAME);
  assert.equal(GAME.length, 18, "eighteen rules, eighteen constellations");
  assert.deepEqual(layout.map((figure) => [figure.key, figure.stars.length]), GAME.map((figure) => [figure.key, figure.stars]), "one constellation a rule, with all its stars");
  assert.deepEqual(starLayout(GAME), layout, "the same sky every time");
  const pitch = STAR_SKY.radius * 2 + STAR_SKY.gap;
  layout.forEach((figure, index) => {
    near(skyAngle(figure.centre, skyDirection(figure.turn, figure.rise)), 0, 1e-9, `${figure.key}: its middle`);
    assert.equal(figure.radius, STAR_SKY.radius, `${figure.key}: the game's sky has room for full-size constellations`);
    assert.ok(Math.abs(figure.turn) <= STAR_SKY.reach && figure.rise >= STAR_SKY.floor && figure.rise <= STAR_SKY.ceiling, `${figure.key} stands at ${figure.turn}, ${figure.rise}`);
    // From the left of the sky to the right, in the figures' order: a subject's rules stand together.
    if (index > 0) assert.ok(figure.turn >= layout[index - 1].turn, `${figure.key} is not to the left of the one before it`);
    for (const other of layout.slice(0, index)) assert.ok(skyAngle(figure.centre, other.centre) >= pitch - 1e-9, `${figure.key} and ${other.key} do not touch: ${skyAngle(figure.centre, other.centre)}`);
    const shape = figureShape(figure.key, figure.stars.length);
    figure.stars.forEach((star, unit) => {
      near(Math.hypot(...star.direction), 1, 1e-12, `${figure.key}, star ${unit}: a unit vector`);
      near(skyAngle(star.direction, figure.centre), Math.hypot(shape[unit].x, shape[unit].y) * STAR_SKY.radius, 1e-9, `${figure.key}, star ${unit}: as far from the middle as its shape says`);
      assert.deepEqual([star.from, star.size], [shape[unit].from, shape[unit].size]);
      // Well above the ridges, and never behind the player's shoulder.
      const rise = (Math.asin(star.direction[1]) * 180) / Math.PI;
      assert.ok(rise > STAR_SKY.floor - STAR_SKY.radius && rise < STAR_SKY.ceiling + STAR_SKY.radius && star.direction[2] < 0, `${figure.key}, star ${unit} is at ${rise} degrees`);
    });
    // Seen from the ground the shape is neither turned over nor upside down: a star on the right of
    // the shape is to the right of the constellation's middle, one at its top is above it.
    const toRight = skyDirection(figure.turn + 90, 0);
    const above = skyDirection(figure.turn, figure.rise + 90);
    figure.stars.forEach((star, unit) => {
      const dot = (axis) => star.direction[0] * axis[0] + star.direction[1] * axis[1] + star.direction[2] * axis[2];
      if (Math.abs(shape[unit].x) > 0.02) assert.equal(Math.sign(dot(toRight)), Math.sign(shape[unit].x), `${figure.key}, star ${unit}: right is right`);
      if (Math.abs(shape[unit].y) > 0.02) assert.equal(Math.sign(dot(above)), Math.sign(shape[unit].y), `${figure.key}, star ${unit}: up is up`);
    });
  });
  // The rules of one subject stand together, maths on the left and French on the right.
  const turns = (keys) => layout.filter((figure) => keys.includes(figure.key)).map((figure) => figure.turn);
  const maths = turns(GAME.slice(0, 7).map((figure) => figure.key));
  const french = turns(LISTS.filter((rule) => rule.subject === "francais").map((rule) => rule.key));
  assert.ok(Math.max(...maths) <= Math.min(...french) && Math.max(...maths) < 0 && Math.min(...french) > 0, `maths ${maths}, French ${french}`);
  // The sky is used on both sides alike.
  const left = layout.filter((figure) => figure.turn < 0).length;
  const right = layout.filter((figure) => figure.turn > 0).length;
  assert.ok(Math.abs(left - right) <= 1, `${left} constellations on the left, ${right} on the right`);
});

test("no star stands on the moon's way, nor under it", () => {
  const layout = starLayout(GAME);
  // Wherever the moon is while it is up (sky.ts: from before it rises to after it sets), every
  // star stays further from its middle than `clear`: the moon's disc is 2.3 degrees in radius.
  let nearest = Infinity;
  for (let clock = -SKY.under; clock <= 1 + SKY.under; clock += 0.002) {
    const moon = moonDirection(clock);
    if (moon[1] < 0) continue;
    for (const figure of layout) for (const star of figure.stars) nearest = Math.min(nearest, skyAngle(moon, star.direction));
  }
  assert.ok(nearest >= STAR_SKY.clear, `the nearest the moon comes to a star: ${nearest} degrees`);
  assert.ok(STAR_SKY.clear > 2.3 + 1.5, "clear of the moon's disc and of its glow");
  // Under the moon's way are the hill, the slab and the banner: every constellation is above the
  // way where the moon passes, all of it.
  for (const figure of layout) {
    for (const star of figure.stars) {
      const turn = (Math.atan2(star.direction[0], -star.direction[2]) * 180) / Math.PI;
      const rise = (Math.asin(star.direction[1]) * 180) / Math.PI;
      const along = (turn - SKY.from) / (SKY.to - SKY.from);
      if (along >= 0 && along <= 1) assert.ok(rise > SKY.low + (SKY.high - SKY.low) * Math.sin(Math.PI * along) + 2.3, `${figure.key}: a star at ${turn}, ${rise} is under the moon's way`);
    }
  }
});

test("a sky with more rules, or fewer, still gives every one its place", () => {
  assert.deepEqual(starLayout([]), []);
  const alone = starLayout([figureFor("vivant", 40)]);
  assert.deepEqual([alone.length, alone[0].turn], [1, 0], "a single constellation stands straight ahead");
  assert.ok(alone[0].rise > SKY.high + STAR_SKY.radius, "above the moon at its highest");
  // A rule keeps its shape whatever the other rules are; only its place changes.
  const inGame = starLayout(GAME).find((figure) => figure.key === "vivant");
  assert.deepEqual(alone[0].stars.map((star) => [star.from, star.size]), inGame.stars.map((star) => [star.from, star.size]));
  const closest = (layout) => {
    let gap = Infinity;
    layout.forEach((figure, index) => layout.slice(0, index).forEach((other) => (gap = Math.min(gap, skyAngle(figure.centre, other.centre)))));
    return gap;
  };
  const sized = (count) => starLayout(Array.from({ length: count }, (_, index) => figureFor(`rule-${index}`, 40)));
  // A few more rules: the sky is used a little higher, constellations keep their size.
  const more = sized(24);
  assert.deepEqual([more.length, more[0].radius], [24, STAR_SKY.radius]);
  assert.ok(Math.max(...more.map((figure) => figure.rise)) > STAR_SKY.ceiling && Math.max(...more.map((figure) => figure.rise)) <= 70, "higher than the ceiling, never overhead");
  assert.ok(closest(more) >= STAR_SKY.radius * 2 + STAR_SKY.gap - 1e-9, `the two closest of 24: ${closest(more)} degrees`);
  // Twice the rules: every constellation is made smaller rather than one be left out, and still none touch.
  const crowded = sized(36);
  assert.equal(crowded.length, 36);
  const { radius } = crowded[0];
  assert.ok(radius < STAR_SKY.radius && radius > STAR_SKY.radius / 2 && crowded.every((figure) => figure.radius === radius), `36 constellations of ${radius} degrees`);
  assert.ok(closest(crowded) >= radius * (2 + STAR_SKY.gap / STAR_SKY.radius) - 1e-9, `the two closest of 36: ${closest(crowded)} degrees`);
  for (const figure of crowded) for (const star of figure.stars) assert.ok(skyAngle(star.direction, figure.centre) <= radius, "stars stay inside a smaller constellation");
  assert.equal(new Set(crowded.map((figure) => `${figure.turn},${figure.rise}`)).size, 36, "each in a place of its own");
});
