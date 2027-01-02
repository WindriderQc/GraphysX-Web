import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SMOKE_TIMEOUT, applySmokeTimeout, launchSmokeBrowser } from "./smoke-harness.mjs";

// "Slime et Marmottes", the night class, as a desktop browser meets it: the lantern of knowledge
// on the left of the clearing, the four lanterns of the subjects it brings out (this journey takes
// the one of maths every time; the three others, the sky of what is known and the parent's page are
// scripts/smoke-slime-subjects.mjs), the two mushrooms that ask the level the first time, a seeded
// maths lesson played to its twelfth placard with the colour of the slime as the answer, its end on
// the slab, and what the device keeps of it. The rules themselves (which placards, how many tries, when
// the level moves) are checked without a browser in test/slime-lab-lesson.test.mjs; the night, its
// stones and its marmots are scripts/smoke-slime-game.mjs, which this class must leave as they are.
// Everything here is played with the mouse stand-in, frames stepped by hand. Headless Chromium has
// no immersive VR: nothing here says whether a placard can be read in a headset from 4.9 m, how
// long a child of six needs to think, or whether a bare hand dipped in a pot dyes the slingshot.

const BASE = (process.env.SMOKE_BASE || "http://127.0.0.1:4173/").replace(/\/?$/, "/");
const ART = process.env.SMOKE_ARTIFACTS || path.resolve("output/smoke");
mkdirSync(ART, { recursive: true });
const origin = new URL(BASE).origin;
const PAGE = "slime-et-marmottes.html";
/** Where the class keeps its notebook on the device; and what the night keeps, which a lesson never writes. */
const LESSON_KEY = "graphysx.slime-et-marmottes.lesson";
const NIGHT_KEYS = ["graphysx.slime-et-marmottes.season", "graphysx.slime-et-marmottes.hill", "graphysx.slime-et-marmottes.night.45"];
/** The two pots, as the palette names their colours, and as the rim of an answered placard takes them. */
const GREEN = 0;
const PINK = 1;
/** The lantern of maths: the first of the four, from the left. */
const MATHS = 0;
const RIMS = ["#b6ff3d", "#ff4fd8"];
/** The rules of each level, in the order the notebook goes through them (lesson.ts). */
const SMALL = ["points-5", "chiffres-5", "addition-10"];
const BIG = ["pair-impair", "multiplication", "multiple-3", "demi"];
/** The lesson of seed 7 on "points-5", as lesson.ts deals it: dots to count, fewer or more than five. */
const SEEDED = ["••••", "•••••••", "••", "•••••••••", "•••••••", "•", "•••••••••", "••••••", "•••", "••••", "•", "••••••••"];

const errors = [];
const outside = [];
const browser = await launchSmokeBrowser();
const out = { shots: [] };
try {
  // One page for the whole journey: what the device keeps is the point.
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  applySmokeTimeout(page);
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!["data:", "blob:"].includes(url.protocol) && url.origin !== origin) outside.push(request.url());
  });
  // Chance is seeded from the first line of the page, and losses of the WebGL context are counted
  // so that a capture is never taken over one (see smoke-slime-lab.mjs).
  await page.addInitScript(() => {
    let a = 2027;
    Math.random = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    window.__contextLosses = 0;
    addEventListener("webglcontextlost", () => { window.__contextLosses++; }, true);
  });

  const state = () => page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const kept = (key) => page.evaluate((name) => window.localStorage.getItem(name), key);
  const keep = (key, value) => page.evaluate(([name, text]) => window.localStorage.setItem(name, text), [key, value]);
  const view = (eye, target) => page.evaluate(([from, to]) => {
    const { camera } = window.__SLIME_LAB__;
    camera.position.set(...from);
    camera.lookAt(...to);
    camera.updateMatrixWorld(true);
  }, [eye, target]);
  const drawing = () => page.evaluate(() => ({ lost: document.querySelector("#lab").getContext("webgl2").isContextLost(), losses: window.__contextLosses }));
  /** A picture of the page as it is. `bare` leaves the page's notice out of it: a player in the headset has none. */
  const shot = async (name, bare = true) => {
    for (let attempt = 0; ; attempt++) {
      await page.waitForFunction(() => !document.querySelector("#lab").getContext("webgl2").isContextLost(), null, { timeout: SMOKE_TIMEOUT });
      const before = await drawing();
      await page.evaluate((hidden) => { document.querySelector("#panel").style.visibility = hidden ? "hidden" : ""; }, bare);
      // Two real frames so the capture shows the state just stepped.
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const picture = await page.screenshot({ path: path.join(ART, name) });
      await page.evaluate(() => { document.querySelector("#panel").style.visibility = ""; });
      const after = await drawing();
      if (!after.lost && after.losses === before.losses) {
        // An empty page with its panel is a 30 kB PNG; the night scene is several times that.
        assert.ok(picture.length > 120_000, `${name} shows the scene, not an empty page: ${picture.length} bytes`);
        out.shots.push(name);
        return;
      }
      assert.ok(attempt < 3, `${name}: the WebGL context kept being lost`);
    }
  };
  /** Open a page of this site on this device, frames stepped by hand from then on, every lesson dealt from seed 7. */
  const open = async (address) => {
    await page.goto(`${BASE}${address}`, { waitUntil: "domcontentloaded", timeout: SMOKE_TIMEOUT });
    await page.waitForFunction(() => !!window.__SLIME_LAB__ && JSON.parse(window.render_game_to_text()).time > 0.3, null, { timeout: SMOKE_TIMEOUT });
    await page.evaluate(() => { window.__SLIME_LAB__.manual(true); window.__SLIME_LAB__.seedRounds(7); });
    return state();
  };
  const steps = (frames) => page.evaluate((count) => { for (let frame = 0; frame < count; frame++) window.__SLIME_LAB__.step(1 / 72); }, frames);
  /**
   * Step until the class is in this phase, then two frames more: the slab and the banner are
   * written with the frame that follows. Returns the frames it took to get there, or -1 after `most` frames.
   */
  const untilPhase = (phase, most) => page.evaluate(([wanted, limit]) => {
    const lab = window.__SLIME_LAB__;
    for (let frame = 0; frame <= limit; frame++) {
      if (lab.school.phase === wanted) {
        lab.step(1 / 72);
        lab.step(1 / 72);
        return frame;
      }
      lab.step(1 / 72);
    }
    return -1;
  }, [phase, most]);
  /**
   * A blob from a pot to the lantern, to a mushroom of the level, or to the far right of the hill,
   * clear of the slab and of every burrow, where it answers nothing.
   */
  const throwAtLantern = (pot = GREEN) => page.evaluate((from) => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.school.lantern.face.centre.toArray(), from); }, pot);
  const throwAtSubject = (subject, pot) => page.evaluate(([index, from]) => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.school.garland.lanterns[index].face.centre.toArray(), from); }, [subject, pot]);
  /**
   * Slime on the lantern of knowledge, then, once its four lanterns hang and can be answered, on
   * the one of maths. What follows is the caller's to see: the level asked, or the lesson.
   */
  const openMaths = async (pot = GREEN) => {
    await throwAtLantern(pot);
    assert.ok((await untilPhase("choosing", 72 * 3)) > 0, "the blob reaches the lantern of knowledge and the class asks the subject");
    const hung = await page.evaluate(() => {
      const lab = window.__SLIME_LAB__;
      for (let frame = 0; frame <= 72 * 3; frame++) {
        if (lab.school.choosing) return frame;
        lab.step(1 / 72);
      }
      return -1;
    });
    assert.ok(hung >= 0, "the four lanterns of the subjects come out");
    await throwAtSubject(MATHS, pot);
  };
  const throwAtSprout = (sprout, pot) => page.evaluate(([index, from]) => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.school.sprouts.ball(index).centre.toArray(), from); }, [sprout, pot]);
  const throwAway = (pot) => page.evaluate((from) => window.__SLIME_LAB__.throwAt(4.6, 0.3, -5.2, from), pot);
  /**
   * Step until a young marmot waits with its placard, and return it as the state tells it. Null if
   * the lesson ended first; `skip` is a burrow to leave alone.
   */
  const nextPupil = (skip = -1, most = 72 * 40) => page.evaluate(([left, limit]) => {
    const lab = window.__SLIME_LAB__;
    for (let frame = 0; frame <= limit; frame++) {
      const school = lab.school.state();
      if (school.phase !== "lesson") return null;
      const pupil = school.pupils.find((one) => one.phase === "out" && one.hittable && one.burrow !== left);
      if (pupil) return pupil;
      lab.step(1 / 72);
    }
    throw new Error("no marmot came out with a placard");
  }, [skip, most]);
  /**
   * Slime from this pot, or from the slingshot, to the marmot of this burrow; then step until the
   * lesson has heard it (one more answer, or one more wrong colour on that marmot), and two frames
   * more for the slab to follow. Returns the frames it took, or -1 if nothing was heard in five seconds.
   */
  const slimeOn = (burrow, pot) => page.evaluate(([index, from]) => {
    const lab = window.__SLIME_LAB__;
    const before = lab.school.state();
    const was = before.pupils.find((one) => one.burrow === index)?.wrong ?? 0;
    if (from === "sling") lab.slingAt(...lab.marmotAt(index));
    else lab.throwAt(...lab.marmotAt(index), from);
    for (let frame = 1; frame <= 72 * 5; frame++) {
      lab.step(1 / 72);
      const now = lab.school.state();
      const pupil = now.pupils.find((one) => one.burrow === index);
      if (now.answered > before.answered || (pupil && pupil.wrong > was)) {
        lab.step(1 / 72);
        lab.step(1 / 72);
        return frame;
      }
    }
    return -1;
  }, [burrow, pot]);
  /** Whether these places are on screen from this view: in front of the camera, inside the picture. */
  const inView = (look, places) => page.evaluate(([[eye, to], points]) => {
    const { camera } = window.__SLIME_LAB__;
    const Vector3 = camera.position.constructor;
    const back = [camera.position.toArray(), camera.quaternion.toArray()];
    camera.position.set(...eye);
    camera.lookAt(...to);
    camera.updateMatrixWorld(true);
    const seen = points.map((place) => { const at = new Vector3(...place).project(camera); return Math.abs(at.x) < 0.95 && Math.abs(at.y) < 0.95 && at.z < 1; });
    camera.position.set(...back[0]);
    camera.quaternion.set(...back[1]);
    camera.updateMatrixWorld(true);
    return seen;
  }, [look, places]);
  const calls = async () => {
    await steps(2);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    return page.evaluate(() => window.__SLIME_LAB__.cost().calls);
  };
  /** The desktop camera; a standing player's eyes on the slab, on the lantern's side of the hill, and on the pots. */
  const DESK = [[0, 1.66, 0.75], [0, 1.05, -3.2]];
  const STANDING = [[0, 1.6, 0], [0, 1.2, -3.3]];
  const LEFT = [[0, 1.6, 0], [-1.5, 0.9, -2.2]];
  const POTS = [[0, 1.6, 0], [0, 0.95, -0.75]];
  const NEAR = [0, 1, 2];
  const WELCOME = "Slime et Marmottes\nLance sur le gong pour veiller";
  const HEAD = "Slime et Marmottes\nLa Veillée\n";
  const IDLE_SLATE = `${HEAD}Lance de la slime sur le gong doré\nLa première des 7 nuits commence`;
  /** Nothing a lesson writes or says is a mark, a count of mistakes or a word for one. */
  const GENTLE = /faux|fausse|erreur|faute|raté|perdu|mauvais|\bnon\b|\d\s*\/\s*\d|%|note\b|points?\b/i;
  const notebook = (level, finished = [0, 0], strong = 0, weak = 0) => JSON.stringify({ v: 1, level, finished, strong, weak });

  // ---- arriving: a lantern on the left, and a night that is what it was
  const idle = await open(PAGE);
  assert.equal(idle.mode, "desktop");
  assert.deepEqual([idle.school.phase, idle.school.level, idle.school.next, idle.school.rule], ["closed", null, null, null], "a device that never came to class: no level, no lesson");
  assert.deepEqual([idle.night.phase, idle.round.phase, idle.round.banner, idle.season.slate], ["idle", "idle", WELCOME, IDLE_SLATE], "the welcome is the night's: the class adds no word to it");
  assert.deepEqual([idle.school.lantern.standing, idle.school.lantern.tucked, idle.school.lantern.opens], [true, 0, true], "the lantern stands, and slime on it opens the class");
  const gong = await page.evaluate(() => window.__SLIME_LAB__.world.gong.centre.toArray());
  const lamp = idle.school.lantern.centre;
  out.mirror = { lamp, gong };
  assert.ok(Math.abs(lamp[0] + gong[0]) < 0.1 && Math.abs(lamp[2] - gong[2]) < 0.1 && Math.abs(lamp[1] - gong[1]) < 0.1, `the lantern hangs where the gong would be in a mirror: ${lamp} against ${gong}`);
  assert.deepEqual([idle.school.sprouts.grown, idle.school.sprouts.asking, idle.school.signs.raised, idle.school.placards.length], [0, false, 0, 0], "no mushroom, no sign on a pot and no placard until the class opens");
  assert.deepEqual(idle.school.open, [0, 1, 2, 3, 4], "the class sits at the near and the side burrows");
  assert.equal(await kept(LESSON_KEY), null, "nothing is kept yet");
  assert.deepEqual(await inView(STANDING, [lamp]), [true], "a standing player has the lantern in view with the slab");
  const panel = await page.evaluate(() => ({ words: document.querySelector("#panel").textContent.replace(/\s+/g, " "), fits: document.querySelector("#panel").scrollHeight <= document.querySelector("#panel").clientHeight }));
  assert.match(panel.words, /lanterne du savoir ouvre la classe de la nuit.*couleur de la slime/, "the page says what the lantern is and how a placard is answered");
  assert.match(panel.words, /L pour la lanterne.*clic gauche pour la slime verte, clic droit pour la rose/, "and the stand-ins of a player without a headset");
  assert.equal(panel.fits, true, "the whole panel still shows at 720 px");
  out.calls = { welcome: await calls() };
  await shot("slime-lesson-welcome.png", false);
  await view(...LEFT);
  await shot("slime-lesson-lantern.png");
  await view(...DESK);

  // ---- slime on the lantern, then on the lantern of maths: the first time, two mushrooms ask the level
  await openMaths(GREEN);
  assert.ok((await untilPhase("asking", 72 * 3)) > 0, "the blob reaches the lantern of maths and the class asks the level");
  await steps(72);
  const asking = await state();
  assert.equal(asking.round.banner, "La classe de la nuit\nPetit ou grand ? Lance sur un champignon");
  assert.equal(asking.season.slate, "La classe de la nuit\nLa Doyenne fait l’école\nQuel âge as-tu ?\nLance sur le petit champignon : 5 à 7 ans\nLance sur le grand champignon : 8 à 10 ans");
  assert.deepEqual([asking.school.sprouts.asking, asking.school.sprouts.picked, asking.school.sprouts.grown > 0.95], [true, -1, true], "both mushrooms are out, and neither is chosen");
  assert.deepEqual([asking.night.phase, asking.round.fieldClear, asking.season.stones.standing, asking.school.lantern.opens], ["idle", false, true, false], "no night began, the discs and the stones stand, and the lantern has nothing more to open");
  assert.equal(asking.splats, 2, "the slime stays on the lantern, and on the lantern of maths that went back down");
  const [small, big] = asking.school.sprouts.centres;
  assert.ok(small[0] < big[0] && small[1] < big[1], `the small mushroom is on the left and lower: ${small} and ${big}`);
  assert.deepEqual([await inView(STANDING, [small, big]), await inView(LEFT, [small, big])], [[true, true], [true, true]], "both are in view, looking at the slab or at the lantern");
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.strikeLantern()), false, "more slime on the lantern answers nothing while it asks");
  assert.equal(await kept(LESSON_KEY), null, "the question itself keeps nothing");
  await view(...STANDING);
  await shot("slime-lesson-level.png");
  await view(...LEFT);
  await shot("slime-lesson-level-left.png");
  await view(...DESK);

  // ---- slime on the small mushroom: the level is kept and the first lesson starts
  await throwAtSprout(0, PINK);
  assert.ok((await untilPhase("lesson", 72 * 3)) > 0, "the blob reaches the small mushroom and the lesson starts");
  const started = await state();
  assert.deepEqual([started.school.level, started.school.rule, started.school.title, started.school.pots], [0, SMALL[0], "Plus petit ou plus grand que 5 ?", "Vert : plus petit que 5 · Rose : plus grand que 5"]);
  assert.equal(await kept(LESSON_KEY), notebook(0), "the level is kept at once");
  assert.deepEqual(started.school.ahead, SEEDED, "a seeded lesson: the same twelve placards every run");
  assert.deepEqual([started.school.cards, started.school.answered, started.school.sprouts.picked, started.school.sprouts.asking], [12, 0, 0, false]);
  assert.equal(started.round.banner, "La classe de la nuit · maths · 5 à 7 ans\nPlus petit ou plus grand que 5 ?", "the banner says the class, the subject, the ages and the rule");
  assert.equal(started.season.slate, "Vert : plus petit que 5 · Rose : plus grand que 5\nLance la bonne couleur sur la pancarte\n[0 sur 12]", "the slab recalls what each pot means");
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.strikeLantern()), false, "the blob that opened the class is not the one that closes it");
  await steps(72 * 3);
  const seated = await state();
  assert.deepEqual([seated.round.fieldClear, seated.season.stones.standing, seated.school.sprouts.grown, seated.school.signs.raised], [true, false, 0, 1], "the discs, the gong and the stones went down, the mushrooms too, and a sign stands behind each pot");
  assert.deepEqual(seated.school.signs.words, ["plus petit que 5", "plus grand que 5"]);
  assert.deepEqual([seated.school.lantern.standing, seated.school.lantern.opens, seated.night.phase, seated.round.phase], [true, false, "idle", "idle"], "the lantern stays, and this is not a night");
  await page.keyboard.press("Enter");
  await steps(10);
  assert.deepEqual([(await state()).night.phase, (await state()).school.phase], ["idle", "lesson"], "the gong's key starts no night during a lesson");

  // ---- the first placard, answered with the right colour at once
  const tally = { first: 0, second: 0, helped: 0, heaps: [[], []] };
  const sorted = (pupil, wrongs) => {
    tally[wrongs === 0 ? "first" : wrongs === 1 ? "second" : "helped"]++;
    tally.heaps[pupil.answer].push(pupil.card);
  };
  /** The rule of this lesson, worked out here: fewer than five dots go in the green pot, more in the pink one. */
  const potFor = (card) => ([...card].length < 5 ? GREEN : PINK);
  const first = await nextPupil();
  assert.deepEqual([first.card, first.answer, first.wrong], [SEEDED[0], potFor(SEEDED[0]), 0], "the first marmot brings the first placard");
  const showing = await state();
  assert.equal(showing.school.placards.length, 1);
  const [board] = showing.school.placards;
  assert.deepEqual([board.burrow, board.text, board.edge], [first.burrow, first.card, ""], "its placard shows over its head, its rim in no pot's colour");
  assert.ok(board.width > 0.4 && board.height > 0.3, `a placard big enough to read: ${board.width.toFixed(2)} m by ${board.height.toFixed(2)} m`);
  assert.deepEqual(await inView(STANDING, [board.at]), [true], "and in view of a standing player");
  const where = (burrow) => (NEAR.includes(burrow) ? "near" : "side");
  const pictured = new Set();
  const picture = async (kind, pupil) => {
    const name = `${kind}-${where(pupil.burrow)}`;
    if (pictured.has(name)) return;
    pictured.add(name);
    await view(...STANDING);
    await shot(`slime-lesson-placard-${name}.png`);
    await view(...DESK);
  };
  await picture("dots", first);
  out.calls.lesson = await calls();
  await view(...POTS);
  await shot("slime-lesson-pots.png");
  await view(...DESK);
  assert.ok((await slimeOn(first.burrow, first.answer)) > 0, "slime of the right colour reaches the marmot");
  sorted(first, 0);
  const right = await state();
  assert.equal(right.school.answered, 1);
  assert.equal(right.season.slate, `Vert : plus petit que 5 · Rose : plus grand que 5\n[${first.card} : ${first.answer ? "plus grand que 5" : "plus petit que 5"}]\n[1 sur 12]`, "the placard goes up on the slab with what it was, and a first light is lit");
  assert.deepEqual(right.school.placards.map((one) => [one.burrow, one.edge]), [[first.burrow, RIMS[first.answer]]], "the placard takes the slime's colour on its rim");
  assert.deepEqual([right.night.phase, right.night.glows, right.hill.lit], ["idle", 0, 0], "a right answer lights nothing on the hill and scores nothing: this is not a night");
  assert.equal(right.sling.color, first.answer, "the slingshot's pouch took the colour of the pot the slime came from");
  await steps(25);
  await view(...STANDING);
  await shot("slime-lesson-right.png");
  await view(...DESK);

  // ---- a wrong colour: the slime slides off, the marmot waits; a second one: the right pot is shown
  const second = await nextPupil();
  assert.equal(second.card, SEEDED[1]);
  assert.ok((await slimeOn(second.burrow, 1 - second.answer)) > 0, "slime of the other colour reaches the marmot");
  const once = await state();
  const shaking = once.school.pupils.find((pupil) => pupil.burrow === second.burrow);
  assert.deepEqual([shaking.phase, shaking.wrong, shaking.no, shaking.hittable, once.school.answered], ["out", 1, true, true, 1], "it shakes its head and waits: nothing is taken away");
  assert.deepEqual([once.school.pulse, once.school.signs.beating], [[false, false], [false, false]], "after one wrong colour no pot is shown yet");
  assert.deepEqual([once.round.banner, once.season.slate], [started.round.banner, right.season.slate], "and nothing is said of it, on the banner or on the slab");
  await steps(20);
  await view(...STANDING);
  await shot("slime-lesson-wrong.png");
  await view(...DESK);
  assert.ok((await slimeOn(second.burrow, 1 - second.answer)) > 0);
  await steps(20);
  const twice = await state();
  const helped = twice.school.pupils.find((pupil) => pupil.burrow === second.burrow);
  assert.deepEqual([helped.phase, helped.wrong, helped.hittable, twice.school.answered], ["out", 2, true, 1], "after the second it still waits");
  const shown = [second.answer === GREEN, second.answer === PINK];
  assert.deepEqual([twice.school.pulse, twice.school.signs.beating], [shown, shown], "and the pot of the right colour pulses");
  assert.deepEqual([twice.round.banner, twice.season.slate], [started.round.banner, right.season.slate], "still without a word");
  await view(...STANDING);
  await shot("slime-lesson-hint.png");
  await view(...POTS);
  await shot("slime-lesson-hint-pots.png");
  await view(...DESK);
  assert.ok((await slimeOn(second.burrow, second.answer)) > 0);
  sorted(second, 2);
  const after = await state();
  assert.deepEqual([after.school.answered, after.school.pulse], [2, [false, false]], "the right colour is taken, and the pot stops pulsing");
  // A placard that needed the pot's help comes back once, in place of the lesson's last one.
  assert.deepEqual(after.school.ahead.filter((card) => card === second.card).length, SEEDED.slice(2).filter((card) => card === second.card).length + 1, "that placard will come back once");
  assert.equal(after.school.ahead.length, 10, "and the lesson is still twelve placards long");

  // ---- the slingshot answers too, in the colour of the last pot touched
  const third = await nextPupil();
  await throwAway(third.answer);
  await steps(10);
  assert.equal((await state()).sling.color, third.answer, "a throw from a pot dyes the pouch at once");
  assert.ok((await slimeOn(third.burrow, "sling")) > 0, "the slingshot's slime reaches the marmot");
  sorted(third, 0);
  assert.equal((await state()).school.answered, 3, "and it is an answer like another");

  // ---- the second try: one wrong colour, then the right one
  const fourth = await nextPupil();
  assert.ok((await slimeOn(fourth.burrow, 1 - fourth.answer)) > 0);
  assert.ok((await slimeOn(fourth.burrow, fourth.answer)) > 0);
  sorted(fourth, 1);
  assert.equal((await state()).school.answered, 4);

  // ---- a placard left alone goes back down, and comes back later; slime on the lantern asks twice
  const fifth = await nextPupil();
  const waited = await page.evaluate((burrow) => {
    const lab = window.__SLIME_LAB__;
    for (let frame = 0; frame <= 72 * 12; frame++) {
      if (lab.school.state().unanswered > 0) return frame / 72;
      lab.step(1 / 72);
    }
    return -1;
  }, fifth.burrow);
  assert.ok(waited > 4 && waited < 8, `the small ones get about six seconds to think: ${waited.toFixed(2)} s`);
  const left = await state();
  assert.deepEqual([left.school.unanswered, left.school.answered, left.school.ahead.length], [1, 4, 8], "the marmot went back down with its placard, which is still to come");
  assert.deepEqual([left.round.banner, left.season.slate.includes("[4 sur 12]")], [started.round.banner, true], "and nothing is said of it");
  const sixth = await nextPupil(fifth.burrow);
  await throwAtLantern(sixth.answer);
  await steps(72);
  const doubting = await state();
  assert.ok(doubting.school.leaving > 4, "slime on the lantern during a lesson does not close it");
  assert.deepEqual([doubting.school.phase, doubting.round.banner], ["lesson", "Fermer la classe ?\nEncore une slime sur la lanterne"], "the banner asks for another");
  // The lantern's light, steady during a lesson, beats again as it does when it invites.
  const beat = await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    const seen = [];
    for (let frame = 0; frame < 72; frame++) {
      lab.step(1 / 72);
      seen.push(lab.school.lantern.lit);
    }
    return [Math.min(...seen), Math.max(...seen)];
  });
  assert.ok(seated.school.lantern.lit === 1 && beat[0] < 0.8 && beat[1] > 0.95, `the lantern's light beats while it asks: ${beat} against a steady ${seated.school.lantern.lit}`);
  await view(...STANDING);
  await shot("slime-lesson-leaving.png");
  await view(...DESK);
  const waiting = await nextPupil();
  assert.ok((await slimeOn(waiting.burrow, waiting.answer)) > 0);
  sorted(waiting, 0);
  const staying = await state();
  assert.deepEqual([staying.school.leaving, staying.school.phase, staying.round.banner], [0, "lesson", started.round.banner], "an answer to a placard forgets it: a blob that missed its marmot closes nothing");

  // ---- the rest of the lesson, every placard right at once, to the twelfth
  for (let guard = 0; guard < 20; guard++) {
    const pupil = await nextPupil();
    if (!pupil) break;
    assert.equal(pupil.answer, potFor(pupil.card), `the pot that answers ${pupil.card}`);
    await picture("dots", pupil);
    assert.ok((await slimeOn(pupil.burrow, pupil.answer)) > 0, `slime reaches the marmot of burrow ${pupil.burrow}`);
    sorted(pupil, 0);
  }
  assert.deepEqual([...pictured].sort(), ["dots-near", "dots-side"], "a placard was seen on a near marmot and on one at the side");
  await steps(72 * 2);
  const over = await state();
  const ended = over.school.ended;
  assert.equal(over.school.phase, "summary");
  assert.deepEqual([ended.rule, ended.answered, ended.cards, ended.short, ended.moved], [SMALL[0], 12, 12, false, 0]);
  assert.deepEqual([ended.first, ended.second, ended.helped], [tally.first, tally.second, tally.helped], "how readily each was sorted is known to the page");
  assert.deepEqual([tally.first, tally.second, tally.helped], [10, 1, 1]);
  assert.deepEqual(ended.sorted, tally.heaps, "every placard is in the heap of its pot, in the order it was answered");
  assert.equal(over.round.banner, "Bravo ! La leçon est finie\nLa lanterne rouvre la classe · le gong ouvre la nuit");
  assert.equal(over.season.slate, `Plus petit ou plus grand que 5 ?\nVert : plus petit que 5 · Rose : plus grand que 5\n[${tally.heaps[0].join(", ")} | ${tally.heaps[1].join(", ")}]\n12 pancartes rangées`, "the slab shows the two heaps and says how many were put away");
  for (const words of [over.round.banner, over.season.slate, twice.round.banner, doubting.round.banner]) assert.doesNotMatch(words, GENTLE, `no mark and no word for a mistake: ${words}`);
  assert.equal(await kept(LESSON_KEY), notebook(0, [1, 0], 0), "the notebook counts one lesson finished; two placards needed more than one throw, so it was not a strong one");
  assert.equal(over.school.next, SMALL[1], "the next lesson is the next rule");
  assert.deepEqual([over.round.fieldClear, over.season.stones.standing, over.school.signs.raised, over.school.placards.length, over.school.lantern.opens], [false, true, 0, 0, true], "back in the clearing: discs, gong and stones stand again, the signs and the placards are gone, the lantern opens the class again");
  assert.deepEqual([over.night.phase, over.night.glows, over.hill.lit, over.season.played], ["idle", 0, 0, 0], "the night and the hill are as they were");
  for (const key of NIGHT_KEYS) assert.equal(await kept(key), null, `a lesson writes nothing of the night's: ${key}`);
  await view(...STANDING);
  await shot("slime-lesson-summary.png");
  await view(...DESK);
  await shot("slime-lesson-summary-desk.png", false);

  // ---- the same device again: the level is found, and the lantern opens the next lesson at once
  const back = await open(PAGE);
  assert.deepEqual([back.school.phase, back.school.level, back.school.next, back.school.kept], ["closed", 0, SMALL[1], notebook(0, [1, 0])], "a reload finds the level and where the class was");
  assert.deepEqual([back.round.banner, back.season.slate], [WELCOME, IDLE_SLATE], "and the welcome of the night");
  await openMaths(PINK);
  assert.ok((await untilPhase("lesson", 72 * 3)) > 0, "no question of age this time: the lesson starts");
  const again = await state();
  assert.deepEqual([again.school.rule, again.school.sprouts.asking, again.school.sprouts.grown], [SMALL[1], false, 0]);
  assert.equal(again.round.banner, "La classe de la nuit · maths · 5 à 7 ans\nPlus petit ou plus grand que 5 ?");
  assert.ok(again.school.ahead.every((card) => /^(?:[0-9]|10)$/.test(card) && card !== "5"), `numbers this time, written in figures, none of them a five: ${again.school.ahead}`);
  // Two slimes on the lantern, one after the other, leave the lesson: what was sorted is shown.
  const figure = await nextPupil();
  await picture("number", figure);
  assert.ok((await slimeOn(figure.burrow, figure.answer)) > 0);
  await throwAtLantern(GREEN);
  await steps(72);
  assert.ok((await state()).school.leaving > 0);
  await throwAtLantern(GREEN);
  assert.ok((await untilPhase("summary", 72 * 6)) > 0, "the second slime on the lantern closes the class");
  const short = await state();
  assert.deepEqual([short.school.ended.short, short.school.ended.answered, short.school.ended.moved], [true, 1, 0]);
  assert.equal(short.round.banner, "La classe s’arrête là\nLa lanterne rouvre la classe · le gong ouvre la nuit");
  assert.ok(short.season.slate.endsWith("\n1 pancarte rangée"), short.season.slate);
  assert.doesNotMatch(`${short.round.banner}\n${short.season.slate}`, GENTLE);
  assert.equal(await kept(LESSON_KEY), notebook(0, [1, 0]), "a lesson left before its end changes nothing in the notebook");
  // The gong, from there, opens the night as it always did: the class gives the slab back and the lantern goes down.
  await page.keyboard.press("Enter");
  await steps(36);
  assert.deepEqual([(await state()).night.phase, (await state()).school.phase, (await state()).round.banner], ["round", "closed", "Nuit 1 · manche 1 sur 3 · le pied\n3"], "the first night starts on its countdown");
  await steps(72 * 2);
  const night = await state();
  assert.deepEqual([night.school.lantern.standing, night.school.lantern.opens, night.round.fieldClear], [false, false, true], "the lantern went down with the stones");
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.strikeLantern()), false, "and opens nothing during a night");

  // ---- a lesson nobody plays ends by itself
  await open(PAGE);
  await openMaths(GREEN);
  assert.ok((await untilPhase("lesson", 72 * 3)) > 0);
  const alone = await untilPhase("closed", 72 * 70);
  assert.ok(alone > 72 * 58 && alone < 72 * 64, `a minute without a throw closes the class: ${(alone / 72).toFixed(1)} s`);
  const quiet = await state();
  assert.deepEqual([quiet.school.ended.short, quiet.school.ended.answered, quiet.round.banner, quiet.season.slate], [true, 0, WELCOME, IDLE_SLATE], "nothing was sorted: the clearing is simply itself again");
  assert.equal(await kept(LESSON_KEY), notebook(0, [1, 0]));

  // ---- the address: the level as a mushroom would set it, and a trial lesson on one rule
  const grown = await open(`${PAGE}?niveau=grand`);
  assert.deepEqual([grown.school.level, grown.school.next, await kept(LESSON_KEY)], [1, BIG[0], notebook(1, [1, 0])], "?niveau=grand sets the level and keeps it");
  await openMaths(GREEN);
  assert.ok((await untilPhase("lesson", 72 * 3)) > 0);
  const parity = await state();
  assert.deepEqual([parity.round.banner, parity.school.pots], ["La classe de la nuit · maths · 8 à 10 ans\nPair ou impair ?", "Vert : pair · Rose : impair"]);
  /** Play a lesson on from here, every placard right at once, picturing one near and one side placard of this kind. */
  const playOn = async (kind, rule) => {
    let played = 0;
    for (let guard = 0; guard < 20; guard++) {
      const pupil = await nextPupil();
      if (!pupil) break;
      if (rule) assert.equal(pupil.answer, rule(pupil.card), `the pot that answers ${pupil.card}`);
      if (kind) await picture(kind, pupil);
      assert.ok((await slimeOn(pupil.burrow, pupil.answer)) > 0, `slime reaches the marmot of burrow ${pupil.burrow}`);
      played++;
    }
    await steps(72 * 2);
    return played;
  };
  assert.equal(await playOn("number", (card) => (Number(card) % 2 === 0 ? GREEN : PINK)), 12);
  const even = await state();
  assert.deepEqual([even.school.phase, even.school.ended.first, even.school.ended.moved, await kept(LESSON_KEY)], ["summary", 12, 0, notebook(1, [1, 1], 1)], "a lesson of the big ones, every placard right at once");
  for (const [rule, kind, title] of [["addition-10", "operation", "Vrai ou faux ?"], ["demi", "fraction", "Plus petit ou plus grand que ½ ?"]]) {
    const trial = await open(`${PAGE}?lecon=${rule}`);
    assert.deepEqual([trial.school.next, trial.school.level], [rule, 1], `?lecon=${rule} asks for that rule, whatever the level`);
    await throwAtLantern(GREEN);
    assert.ok((await untilPhase("lesson", 72 * 3)) > 0);
    const taught = await state();
    assert.equal(taught.school.rule, rule);
    assert.equal(taught.school.title, title);
    assert.equal(await playOn(kind), 12);
    assert.deepEqual([(await state()).school.phase, await kept(LESSON_KEY)], ["summary", notebook(1, [1, 1], 1)], "a trial lesson leaves the notebook as it was");
  }
  out.pictured = [...pictured].sort();
  assert.deepEqual(out.pictured, ["dots-near", "dots-side", "fraction-near", "fraction-side", "number-near", "number-side", "operation-near", "operation-side"], "every kind of placard was pictured near and at the side");
  assert.equal((await open(`${PAGE}?lecon=rien`)).school.next, BIG[1], "a rule that does not exist is not asked for");

  // ---- three strong lessons in a row take a small one up, and the slab says so
  await keep(LESSON_KEY, notebook(0, [2, 0], 2));
  const rising = await open(PAGE);
  assert.deepEqual([rising.school.level, rising.school.next], [0, SMALL[2]]);
  await openMaths(GREEN);
  assert.ok((await untilPhase("lesson", 72 * 3)) > 0);
  assert.equal(await playOn(null), 12);
  const risen = await state();
  assert.deepEqual([risen.school.ended.moved, risen.school.level, risen.school.next, await kept(LESSON_KEY)], [1, 1, BIG[0], notebook(1, [3, 0])]);
  assert.ok(risen.season.slate.endsWith("\n12 pancartes rangées\nTu passes chez les grands !"), risen.season.slate);
  await view(...STANDING);
  await shot("slime-lesson-moved-up.png");
  await view(...DESK);

  // ---- whatever the device holds, the class can be played; and ?partie=neuve puts the notebook away with the rest
  await keep(LESSON_KEY, '{"v":1,"level":1,"finis');
  assert.deepEqual([(await open(PAGE)).school.level, (await state()).school.next], [null, null], "a notebook cut short in the writing is a new one: the level is asked again");
  await keep(LESSON_KEY, notebook(1, [0, 2]));
  const fresh = await open(`${PAGE}?partie=neuve`);
  assert.deepEqual([fresh.school.level, await kept(LESSON_KEY)], [null, null], "a game from nothing has no level");
  await openMaths(GREEN);
  assert.ok((await untilPhase("asking", 72 * 3)) > 0, "and the class asks it again");
  // The gong while the mushrooms ask: the night starts, and the question goes away.
  await page.keyboard.press("Enter");
  await steps(72 * 2);
  const started2 = await state();
  assert.deepEqual([started2.night.phase, started2.school.phase, started2.school.sprouts.grown, await kept(LESSON_KEY)], ["round", "closed", 0, null]);

  // ---- the lab, on the same device, has no class
  const lab = await open("slime-lab.html");
  assert.equal(lab.school, undefined, "the lab's state says nothing of a class");
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.school), null);
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.strikeLantern()), false);
  await page.keyboard.press("KeyL");
  await steps(20);
  assert.deepEqual([(await state()).night.phase, (await state()).splats], ["idle", 0], "and the lantern's key does nothing there");

  out.tally = tally;
  out.summary = over;
  out.contextLosses = (await drawing()).losses;
  assert.deepEqual(outside, [], `no outside requests: ${outside.join(", ")}`);
  assert.deepEqual(errors, [], `no console errors: ${errors.join(" | ")}`);
  writeFileSync(path.join(ART, "slime-lesson.json"), JSON.stringify(out, null, 2));
  console.log("slime lesson smoke OK", JSON.stringify({ lesson: `${ended.answered}/${ended.cards} pancartes, ${ended.first} du premier coup, ${ended.second} au second, ${ended.helped} avec le pot`, thought: `${waited.toFixed(2)} s`, quiet: `${(alone / 72).toFixed(1)} s`, pictured: out.pictured.length, calls: out.calls }));
} finally {
  await browser.close();
}
