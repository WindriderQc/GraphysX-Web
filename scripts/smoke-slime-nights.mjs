import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SMOKE_TIMEOUT, applySmokeTimeout, launchSmokeBrowser } from "./smoke-harness.mjs";

// "Slime et Marmottes", the seven nights of the season, as a desktop browser meets them: the third
// pot a first night earns, which a reload finds and a lesson of the class sends back into the ground;
// then each night from the second to the seventh played as a trial (?nuit=2 … ?nuit=7) for what it
// has of its own: the twins, the mist, the wind, the shy ones, the colours asked for, and the
// Doyenne's farewell. A trial night keeps nothing: what the device holds is read before and after.
// The season, its stones and the first night are scripts/smoke-slime-game.mjs; the rules of each
// night are checked without a browser in test/slime-lab-traits.test.mjs.
// Everything here is played with the mouse stand-in, frames stepped by hand, rounds dealt from seed
// 7. Headless Chromium has no immersive VR: nothing here says whether a five-year-old understands a
// night without reading, whether bare hands keep up with twins or lead a throw into the wind, whether
// the mist hides too much or the third pot stands where a hand finds it. The address settings
// (?nuit=, ?vent=, ?brume=, ?jumelles=, ?timides=, ?couleurs=, ?doyenne=, ?pot3=) are there for a
// person in the headset to say.

const BASE = (process.env.SMOKE_BASE || "http://127.0.0.1:4173/").replace(/\/?$/, "/");
const ART = process.env.SMOKE_ARTIFACTS || path.resolve("output/smoke");
mkdirSync(ART, { recursive: true });
const origin = new URL(BASE).origin;
const PAGE = "slime-et-marmottes.html";
const SEASON_KEY = "graphysx.slime-et-marmottes.season";
const HILL_KEY = "graphysx.slime-et-marmottes.hill";
const RECORD_KEY = "graphysx.slime-et-marmottes.night.45";
const LESSON_KEY = "graphysx.slime-et-marmottes.lesson";
const [GREEN, PINK, BLUE] = [0, 1, 2];
/** The burrows of the hill by row, as field.ts lays them: the foot, the side, the ridge. */
const FOOT = [0, 1, 2];
const SIDE = [3, 4];
/** What a marmot is worth at its burrow, and what the golden one is worth anywhere. */
const worth = (burrow) => (FOOT.includes(burrow) ? 10 : SIDE.includes(burrow) ? 20 : 30);
const GOLDEN = 50;

const errors = [];
const outside = [];
const sent = [];
const browser = await launchSmokeBrowser();
const out = { shots: [], calls: {} };
try {
  // One page for the whole journey: what the device keeps, and what a trial leaves alone, is the point.
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  applySmokeTimeout(page);
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!["data:", "blob:"].includes(url.protocol) && url.origin !== origin) outside.push(request.url());
    // Everything stays on the device: the page only ever asks for its own files.
    if (request.method() !== "GET") sent.push(`${request.method()} ${request.url()}`);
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
  /** Everything this device keeps, key by key. */
  const device = () => page.evaluate(() => Object.fromEntries(Object.keys(window.localStorage).sort().map((key) => [key, window.localStorage.getItem(key)])));
  const view = (eye, target) => page.evaluate(([from, to]) => {
    const { camera } = window.__SLIME_LAB__;
    camera.position.set(...from);
    camera.lookAt(...to);
    camera.updateMatrixWorld(true);
  }, [eye, target]);
  const drawing = () => page.evaluate(() => ({ lost: document.querySelector("#lab").getContext("webgl2").isContextLost(), losses: window.__contextLosses }));
  /** A picture of the page as it is, without the page's notices: a player in the headset has none. */
  const shot = async (name) => {
    for (let attempt = 0; ; attempt++) {
      await page.waitForFunction(() => !document.querySelector("#lab").getContext("webgl2").isContextLost(), null, { timeout: SMOKE_TIMEOUT });
      const before = await drawing();
      await page.evaluate(() => { for (const id of ["#panel", "#recap"]) document.querySelector(id).style.visibility = "hidden"; });
      // Two real frames so the capture shows the state just stepped.
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const picture = await page.screenshot({ path: path.join(ART, name) });
      await page.evaluate(() => { for (const id of ["#panel", "#recap"]) document.querySelector(id).style.visibility = ""; });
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
  /** Open a page of this site on this device, frames stepped by hand from then on, every round dealt from seed 7. */
  const open = async (address) => {
    await page.goto(`${BASE}${address}`, { waitUntil: "domcontentloaded", timeout: SMOKE_TIMEOUT });
    await page.waitForFunction(() => !!window.__SLIME_LAB__ && JSON.parse(window.render_game_to_text()).time > 0.3, null, { timeout: SMOKE_TIMEOUT });
    await page.evaluate(() => { window.__SLIME_LAB__.manual(true); window.__SLIME_LAB__.seedRounds(7); });
    return state();
  };
  const steps = (frames) => page.evaluate((count) => { for (let frame = 0; frame < count; frame++) window.__SLIME_LAB__.step(1 / 72); }, frames);
  /**
   * Step until `test`, a function of the lab written as text, is true. Returns the frames it took,
   * or -1 after `most` frames.
   */
  const until = (test, most) => page.evaluate(([source, limit]) => {
    const lab = window.__SLIME_LAB__;
    const met = new Function("lab", `return (${source})(lab);`);
    for (let frame = 0; frame <= limit; frame++) {
      if (met(lab)) return frame;
      lab.step(1 / 72);
    }
    return -1;
  }, [test.toString(), most]);
  /** What a blob on the gong does, then on to the round being played. */
  const gong = async () => {
    await page.keyboard.press("Enter");
    await steps(1);
    const struck = await state();
    assert.ok((await until((lab) => lab.round.phase === "playing", 72 * 5)) > 0, "the gong starts a round");
    return struck;
  };
  /**
   * Play the round on from here, a blob thrown at every marmot as it can be hit, as the mouse would,
   * from the pot `from(marmot, burrow)` says (each in turn when it says nothing). Stops at the
   * round's end, or as soon as `stop(lab)` is true. Returns the blobs thrown, the marmots hit at each
   * burrow, the most golden marmots ever out together, and whether a marmot ever waited.
   */
  const playRound = (options = {}) => page.evaluate(([fromSource, stopSource]) => {
    const lab = window.__SLIME_LAB__;
    const from = fromSource ? new Function("marmot", "burrow", `return (${fromSource})(marmot, burrow);`) : () => undefined;
    const stop = stopSource ? new Function("lab", `return (${stopSource})(lab);`) : () => false;
    const seen = { thrown: 0, hitsAt: lab.round.marmots.map(() => 0), golden: 0, waited: false, twins: 0, peeked: 0, wished: 0 };
    const aimed = new Set();
    let hits = lab.round.hits;
    while (lab.round.phase === "playing" && !stop(lab)) {
      seen.waited ||= lab.round.waiting;
      seen.golden = Math.max(seen.golden, lab.round.marmots.filter((marmot) => marmot.golden && marmot.phase !== "hidden").length);
      lab.round.marmots.forEach((marmot, burrow) => {
        if (marmot.phase === "hidden") {
          aimed.delete(burrow);
          return;
        }
        if (aimed.has(burrow) || !lab.round.hittable(burrow)) return;
        aimed.add(burrow);
        seen.twins += Number(marmot.twin >= 0);
        seen.wished += Number(marmot.wish >= 0);
        lab.throwAt(...lab.marmotAt(burrow), from(marmot, burrow));
        seen.thrown++;
      });
      seen.peeked += Number(lab.round.marmots.some((marmot) => marmot.peek > 0 && marmot.phase === "rising"));
      lab.step(1 / 72);
      if (lab.round.hits > hits) {
        hits = lab.round.hits;
        seen.hitsAt[lab.round.struck.burrow]++;
      }
    }
    return seen;
  }, [options.from?.toString() ?? null, options.stop?.toString() ?? null]);
  /** A blob from this pot to the marmot of this burrow, then on until the round has one more marmot hit. The frames it took, or -1. */
  const slimeOn = async (burrow, pot) => {
    const before = (await state()).round.hits;
    await page.evaluate(([index, from]) => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.marmotAt(index), from); }, [burrow, pot]);
    return page.evaluate(([hits, limit]) => {
      const lab = window.__SLIME_LAB__;
      for (let frame = 0; frame <= limit; frame++) {
        if (lab.round.hits > hits) return frame;
        lab.step(1 / 72);
      }
      return -1;
    }, [before, 72 * 3]);
  };
  /** What the last frame cost to draw, after two real frames. */
  const calls = async () => {
    await steps(2);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    return page.evaluate(() => window.__SLIME_LAB__.cost().calls);
  };
  /** Where the newest splat lies, in the world. */
  const landed = () => page.evaluate(() => { const lab = window.__SLIME_LAB__; return lab.piece("splats", lab.state().splats - 1).matrix.slice(12, 15); });
  const plural = (count, word) => `${count} ${word}${count > 1 ? "s" : ""}`;
  const moonsOf = (hits, came) => (came ? [0.4, 0.6, 0.8].filter((share) => hits / came >= share).length : 0);
  const HEAD = "Slime et Marmottes\nLa Veillée\n";
  const TRIAL_LINE = "Nuit d’essai : rien n’est gardé sur cet appareil";
  /** The seven nights, as the slab names them. */
  const NAMES = [
    "La première nuit : la première marmotte t’attend", "Les jumelles : elles sortent à deux", "La brume : ta lumière la chasse", "Le vent : il pousse la slime",
    "Les timides : elles regardent avant de sortir", "Les couleurs : chacune réclame la sienne", "La nuit de la Doyenne : elle t’attend à la fin",
  ];
  const KINDS = ["first", "twins", "mist", "wind", "shy", "wish", "elder"];
  /** The desktop camera; a standing player's eyes on the slab, on the whole hill, on the pots; a close look at the foot of the slab. */
  const DESK = [[0, 1.66, 0.75], [0, 1.05, -3.2]];
  const STANDING = [[0, 1.6, 0], [0, 1.2, -3.3]];
  const HILL = [[0, 1.6, 0], [0, 1.75, -6]];
  const POTS = [[0, 1.6, 0], [0, 0.95, -0.75]];
  const STONES = [[0, 1.2, -1.45], [0, 0.62, -3.2]];
  /** The three burrows at the foot of the hill, from a little in front of the bench. */
  const FOOTHILL = [[0, 1.6, -0.2], [0, 0.55, -2.8]];
  /** A close look at the marmot of this burrow, from the player's side. */
  const near = async (burrow) => {
    const at = await page.evaluate((index) => window.__SLIME_LAB__.marmotAt(index), burrow);
    await view([at[0] * 0.4, at[1] + 1.1, at[2] + 2.6], [at[0], at[1] + 0.25, at[2]]);
  };
  /** Three pictures of the same moment: the standing player's, the desktop's, and a third one. */
  const pictures = async (name, third = HILL, label = "hill") => {
    await view(...STANDING);
    await shot(`slime-nights-${name}-standing.png`);
    await view(...DESK);
    await shot(`slime-nights-${name}-desk.png`);
    if (third) {
      await view(...third);
      await shot(`slime-nights-${name}-${label}.png`);
    }
    await view(...DESK);
  };

  // ================================================================ the third pot
  // ---- a device that has never played: two pots, the third one in the ground
  const idle = await open(PAGE);
  assert.deepEqual(await device(), {}, "nothing is kept yet");
  assert.deepEqual([idle.season.third, idle.season.gifted, idle.season.trial, idle.season.trait, idle.season.coming], [false, false, null, null, "first"]);
  assert.deepEqual(idle.nightly.pots.map((pot) => [pot.color, pot.ready]), [[GREEN, true], [PINK, true], [BLUE, false]], "the third pot is not there to take from");
  assert.deepEqual([idle.nightly.thirdUp, await page.evaluate(() => window.__SLIME_LAB__.third.group.visible)], [0, false], "it is in the ground, and not drawn");
  assert.deepEqual([idle.nightly.mist.on, idle.nightly.drawn.misty, idle.nightly.drawn.windy, idle.nightly.wind.push], [false, false, false, 0], "no weather on the hill");
  assert.equal(idle.season.slate, `${HEAD}Lance de la slime sur le gong doré\nLa première des 7 nuits commence`, "the first welcome is the one it was");
  // A blob asked from the third pot comes from one that is there; clicks go from the two pots in turn.
  await page.evaluate(() => window.__SLIME_LAB__.throwAt(4.6, 0.3, -5.2, 2));
  const early = (await state()).nightly.from;
  assert.ok(early === GREEN || early === PINK, `no slime from a pot that is not there: ${early}`);
  out.turns = [];
  for (let click = 0; click < 4; click++) {
    await page.evaluate(() => window.__SLIME_LAB__.throwAt(4.6, 0.3, -5.2));
    out.turns.push((await state()).nightly.from);
  }
  assert.deepEqual([...new Set(out.turns)].sort(), [GREEN, PINK], `the two pots in turn: ${out.turns}`);
  await steps(72 * 3);
  await view(...POTS);
  await shot("slime-nights-two-pots.png");
  await view(...STONES);
  await shot("slime-nights-stones-emblems.png");
  await view(...DESK);

  // ---- the first night, played through: at its dawn the third pot grows
  await gong();
  for (let stage = 0; stage < 3; stage++) {
    const played = await playRound();
    assert.ok(played.thrown > 4, `round ${stage + 1} of the first night is played: ${played.thrown} blobs`);
    assert.deepEqual([played.twins, played.peeked, played.wished], [0, 0, 0], "the first night has no twin, no shy one and no wish");
    if (stage < 2) await gong();
  }
  await steps(72);
  const dawn = await state();
  const first = { glows: dawn.night.glows, hits: dawn.night.hits, came: dawn.night.out, moons: dawn.night.moons };
  assert.deepEqual([dawn.night.phase, dawn.season.night, dawn.season.next], ["dawn", 0, 1]);
  assert.deepEqual([dawn.season.third, dawn.season.gifted, dawn.season.trait, dawn.season.coming], [true, true, "first", "twins"], "the first night played through earns the third pot");
  assert.equal(
    dawn.season.slate,
    `${HEAD}[${plural(first.moons, "lune")} sur 3]\nNuit 1 : ${plural(first.moons, "lune")} sur 3\n${plural(first.glows, "lueur")} · ${plural(first.hits, "marmotte")} sur ${first.came}\nUn pot de plus s’allume : la slime bleue !\nLe gong ouvre la nuit 2 : les jumelles`,
    "the slab says so, and names the night that comes",
  );
  assert.ok(dawn.nightly.thirdUp > 0 && dawn.nightly.thirdUp < 1 && !dawn.nightly.pots[2].ready, `it is growing: ${dawn.nightly.thirdUp}`);
  await view(...POTS);
  await shot("slime-nights-third-pot-growing.png");
  await steps(72 * 2);
  const grown = await state();
  assert.deepEqual([grown.nightly.thirdUp, grown.nightly.pots[2].ready, await page.evaluate(() => window.__SLIME_LAB__.third.group.visible)], [1, true, true], "two seconds later it stands on the bench");
  const [left, right, middle] = grown.nightly.pots;
  assert.ok(middle.at[0] === 0 && middle.at[1] > left.at[1] && middle.radius < left.radius, `between the two others, nearer, smaller: ${JSON.stringify(middle)}`);
  assert.ok(Math.hypot(middle.at[0] - right.at[0], middle.at[1] - right.at[1]) > middle.radius + right.radius + 0.05, "a hand in one pot is not in the other");
  await shot("slime-nights-third-pot.png");
  await pictures("dawn-gift", null);
  // Now a blob can come from it, and clicks go from the three pots in turn.
  await page.evaluate(() => window.__SLIME_LAB__.throwAt(4.6, 0.3, -5.2, 2));
  assert.equal((await state()).nightly.from, BLUE, "slime from the third pot");
  out.turns3 = [];
  for (let click = 0; click < 6; click++) {
    await page.evaluate(() => window.__SLIME_LAB__.throwAt(4.6, 0.3, -5.2));
    out.turns3.push((await state()).nightly.from);
  }
  assert.deepEqual([...new Set(out.turns3)].sort(), [GREEN, PINK, BLUE], `the three pots in turn: ${out.turns3}`);
  // The keys 1, 2 and 3 choose the pot of the clicks that follow, and 0 gives the turn back.
  await page.keyboard.press("Digit3");
  for (let click = 0; click < 3; click++) {
    await page.evaluate(() => window.__SLIME_LAB__.throwAt(4.6, 0.3, -5.2));
    assert.equal((await state()).nightly.from, BLUE, "3: the third pot, click after click");
  }
  await page.keyboard.press("Digit1");
  await page.evaluate(() => window.__SLIME_LAB__.throwAt(4.6, 0.3, -5.2));
  assert.equal((await state()).nightly.from, GREEN);
  await page.keyboard.press("Digit0");
  // Nothing more is kept for it than the season: the three keys the night always wrote.
  const owned = await device();
  assert.deepEqual(Object.keys(owned), [HILL_KEY, RECORD_KEY, SEASON_KEY], "no key of its own on the device");
  assert.equal(owned[SEASON_KEY], `{"v":1,"nights":"${first.moons}------"}`, "and the season is written as it always was");
  out.first = first;

  // ---- the same device again: the pot is there from the first frame, and the slab names the second night
  const found = await open(PAGE);
  assert.deepEqual([found.season.third, found.season.gifted, found.nightly.thirdUp, found.nightly.pots[2].ready], [true, false, 1, true], "a reload finds the third pot standing: nothing grows again");
  assert.equal(found.season.slate, `${HEAD}Lance sur le gong : nuit 2 sur 7\n${NAMES[1]}\n${plural(first.moons, "lune")} sur 21 · une pierre de lune rejoue sa nuit`, "the slab says what the night that comes has of its own");
  assert.deepEqual([found.season.coming, found.season.stones.signs], ["twins", `1:played${first.moons},next0,asleep0,asleep0,asleep0,asleep0,asleep0`]);
  await pictures("kept", STONES, "stones");

  // ---- the night class: the two other pots are the answers, and the third one goes back into the ground
  await open(`${PAGE}?niveau=petit`);
  await page.evaluate(() => window.__SLIME_LAB__.strikeLantern());
  assert.ok((await until((lab) => lab.school.choosing, 72 * 6)) > 0, "the lantern of knowledge brings the four lanterns out");
  assert.equal((await state()).nightly.pots[2].ready, true, "choosing a subject is not yet a lesson: the pot is still there");
  await page.evaluate(() => window.__SLIME_LAB__.chooseSubject(0));
  assert.ok((await until((lab) => lab.school.phase === "lesson", 72 * 6)) >= 0, "a lesson of maths starts");
  await steps(1);
  const seated = await state();
  assert.deepEqual(seated.nightly.pots.map((pot) => pot.ready), [true, true, false], "from the first frame of the lesson no hand takes from the third pot");
  await page.evaluate(() => window.__SLIME_LAB__.throwAt(4.6, 0.3, -5.2, 2));
  assert.ok((await state()).nightly.from < BLUE, "and no blob comes from it");
  await steps(72 * 2);
  assert.deepEqual([(await state()).nightly.thirdUp, await page.evaluate(() => window.__SLIME_LAB__.third.group.visible)], [0, false], "two seconds later it is in the ground");
  await view(...POTS);
  await shot("slime-nights-class-two-pots.png");
  await view(...DESK);
  // Two slimes on the lantern leave the lesson: the pot comes back.
  await page.evaluate(() => window.__SLIME_LAB__.strikeLantern());
  await steps(36);
  await page.evaluate(() => window.__SLIME_LAB__.strikeLantern());
  assert.ok((await until((lab) => lab.school.phase !== "lesson", 72 * 8)) >= 0, "the lesson is left");
  await steps(72 * 2);
  const back = await state();
  assert.deepEqual([back.nightly.thirdUp, back.nightly.pots[2].ready, back.season.gifted], [1, true, false], "after the lesson the third pot stands again, without its fanfare");
  // What the class wrote is its own: the night's keys are as the first dawn left them.
  const schooled = await device();
  for (const key of [SEASON_KEY, HILL_KEY, RECORD_KEY]) assert.equal(schooled[key], owned[key], `${key} as the dawn left it`);
  assert.ok(Object.keys(schooled).every((key) => key.startsWith("graphysx.slime-et-marmottes.")), `only the game's own keys: ${Object.keys(schooled)}`);
  assert.notEqual(schooled[LESSON_KEY], undefined, "the class keeps its notebook, as it did");

  // ================================================================ the six other nights, each as a trial
  /** What the device holds before any trial: every trial must leave it so. */
  const before = await device();
  /** Open night `number` (1 to 7) as a trial, and check what every trial has: its own season, a hill kept nowhere, the night named on the slab. */
  const trial = async (number, more = "") => {
    const opened = await open(`${PAGE}?nuit=${number}${more}`);
    const nights = Array.from({ length: 7 }, (_, night) => (night < number - 1 ? 0 : -1));
    assert.deepEqual([opened.season.trial, opened.season.next, opened.season.nights, opened.season.night], [number - 1, number - 1, nights, -1], `?nuit=${number}: a season of its own, which the gong takes to night ${number}`);
    assert.deepEqual([opened.season.coming, opened.season.third, opened.season.gifted], [KINDS[number - 1], number > 1, false]);
    assert.deepEqual([opened.hill.kept, opened.hill.lit], [false, 0], "a dark hill that is kept nowhere");
    assert.equal(opened.season.stones.signs, `${number - 1}:${nights.map((moons, night) => (night === number - 1 ? "next0" : moons < 0 ? "asleep0" : "played0")).join(",")}`);
    const asks = number === 1 ? "Lance de la slime sur le gong doré" : `Lance sur le gong : nuit ${number} sur 7\n${NAMES[number - 1]}`;
    assert.equal(opened.season.slate, `${HEAD}${asks}\n${TRIAL_LINE}`, "the slab names the night and says it is a trial");
    assert.deepEqual(await device(), before, "opening a trial writes nothing and puts nothing away");
    return opened;
  };

  // ---- night 2, the twins
  await trial(2);
  await pictures("2-twins-welcome", STONES, "stones");
  const two = await gong();
  assert.deepEqual([two.season.night, two.season.trait, two.round.banner], [1, "twins", "Nuit 2 · manche 1 sur 3 · le pied\n3"]);
  assert.ok((await until((lab) => lab.round.marmots.filter((marmot) => marmot.phase === "out").length === 2, 72 * 6)) > 0, "two marmots are out together");
  const pair = (await state()).nightly.out;
  assert.equal(pair.length, 2);
  assert.deepEqual([pair[0].twin, pair[1].twin, pair[0].golden, pair[1].golden], [pair[1].burrow, pair[0].burrow, false, false], "they are twins, each the other's");
  assert.ok(FOOT.includes(pair[0].burrow) && FOOT.includes(pair[1].burrow) && pair[0].burrow !== pair[1].burrow, "out of two burrows at the foot of the hill");
  await pictures("2-twins");
  // One twin is a marmot like another; the second one makes the pair: ten glows more, and a light more at each burrow.
  assert.ok((await slimeOn(pair[0].burrow, GREEN)) > 0, "a blob meets the first twin");
  const one = await state();
  assert.deepEqual([one.round.score, one.round.hits, one.nightly.struck.twin, one.hill.lit], [10, 1, -1, 1], "one twin: what its burrow is worth, one light");
  assert.ok((await slimeOn(pair[1].burrow, PINK)) > 0, "a blob meets its sister");
  const both = await state();
  assert.deepEqual([both.round.score, both.round.hits, both.nightly.struck.twin, both.nightly.struck.points], [30, 2, pair[0].burrow, 20], "both twins: ten glows more");
  assert.equal(both.hill.lit, 4, "its own light, and one more for each of the two");
  assert.deepEqual([both.hill.lights[pair[0].burrow], both.hill.lights[pair[1].burrow]], ["00", "11"], "each burrow's lights in the colour its marmot was given");
  await steps(20);
  await view(...FOOTHILL);
  await shot("slime-nights-2-twins-hit.png");
  await view(...DESK);
  const twinRound = await playRound();
  assert.ok(twinRound.twins >= twinRound.thrown * 0.8, `nearly every marmot of the round has a twin: ${twinRound.twins} of ${twinRound.thrown}`);
  await steps(72 * 2);
  const twoPause = await state();
  assert.equal(twoPause.season.slate, `${HEAD}Nuit 2 sur 7 · manche 2 sur 3 : le flanc\n${NAMES[1]}\nLance sur le gong pour continuer`, "the pause recalls what the night has of its own");
  await view(...STANDING);
  await shot("slime-nights-2-twins-pause-standing.png");
  await view(...DESK);
  out.twins = { pair: pair.map((marmot) => marmot.burrow), round: twinRound };

  // ---- night 3, the mist
  const three = await trial(3);
  assert.deepEqual([three.nightly.mist.on, three.nightly.drawn.misty], [false, false], "no mist before the night begins");
  const misted = three.nightly.mist.over;
  assert.deepEqual(misted, three.nightly.mist.veil.map((_, burrow) => burrow).filter((burrow) => !FOOT.includes(burrow)), "the mist will lie over the side and the ridge");
  assert.ok(misted.length >= 4);
  await gong();
  await steps(72 * 2);
  const veiled = await state();
  assert.deepEqual([veiled.season.trait, veiled.nightly.mist.on, veiled.nightly.mist.left, veiled.nightly.drawn.misty], ["mist", true, 1, true]);
  veiled.nightly.mist.veil.forEach((veil, burrow) => assert.equal(veil, misted.includes(burrow) ? 1 : 0, `burrow ${burrow}`));
  veiled.nightly.drawn.mist.forEach((drawn, burrow) => assert.equal(drawn, misted.includes(burrow) ? 1 : 0, `what is drawn over burrow ${burrow}`));
  await pictures("3-mist");
  const mistFoot = await playRound();
  assert.ok(mistFoot.thrown > 4);
  assert.equal((await state()).nightly.mist.left, 1, "marmots hit at the foot of the hill thin nothing: the mist is further up");
  await steps(72 * 2);
  assert.equal((await state()).season.slate, `${HEAD}Nuit 3 sur 7 · manche 2 sur 3 : le flanc\n${NAMES[2]}\nLance sur le gong pour continuer`);
  assert.equal((await state()).nightly.drawn.misty, true, "the mist stays through the pause");
  await gong();
  // A marmot out in the mist, seen from close and from the bench, then hit: the mist thins over its burrow.
  assert.ok((await until((lab) => lab.round.marmots.some((marmot, burrow) => burrow >= 3 && marmot.phase === "out" && !marmot.golden), 72 * 30)) > 0, "a marmot comes out of a misted burrow");
  const inMist = (await state()).nightly.out.find((marmot) => marmot.burrow >= 3 && marmot.phase === "out");
  await near(inMist.burrow);
  await shot("slime-nights-3-mist-marmot.png");
  await view(...STANDING);
  await shot("slime-nights-3-mist-marmot-standing.png");
  await view(...DESK);
  assert.ok((await slimeOn(inMist.burrow, GREEN)) > 0, "slime reaches a marmot in the mist");
  const thinned = await state();
  assert.ok(Math.abs(thinned.nightly.mist.veil[inMist.burrow] - 2 / 3) < 1e-9, `one marmot hit: a third of the mist is gone there: ${thinned.nightly.mist.veil[inMist.burrow]}`);
  assert.ok(thinned.nightly.mist.left < 1);
  const hitsAt = misted.map(() => 0);
  hitsAt[misted.indexOf(inMist.burrow)]++;
  for (let stage = 1; stage < 3; stage++) {
    const played = await playRound();
    misted.forEach((burrow, index) => { hitsAt[index] += played.hitsAt[burrow]; });
    if (stage === 1) {
      await steps(72 * 2);
      await view(...STANDING);
      await shot("slime-nights-3-mist-thinned-standing.png");
      await view(...HILL);
      await shot("slime-nights-3-mist-thinned-hill.png");
      await view(...DESK);
      await gong();
    }
  }
  const cleared = await state();
  misted.forEach((burrow, index) => assert.ok(Math.abs(cleared.nightly.mist.veil[burrow] - Math.max(0, 1 - hitsAt[index] / 3)) < 1e-9, `burrow ${burrow}: ${hitsAt[index]} marmots hit, mist ${cleared.nightly.mist.veil[burrow]}`));
  assert.ok(hitsAt.some((hits) => hits >= 3), `three marmots hit at one burrow chase the mist from it: ${hitsAt}`);
  assert.ok(cleared.nightly.mist.left < 0.6, `a night played by arithmetic clears most of the hill: ${cleared.nightly.mist.left}`);
  await steps(72 * 3);
  const mistDawn = await state();
  assert.deepEqual([mistDawn.night.phase, mistDawn.nightly.drawn.misty], ["dawn", false], "at dawn the mist is gone");
  assert.equal(mistDawn.season.slate.split("\n").at(-1), "Le gong ouvre la nuit 4 : le vent", "and the slab names the night that comes");
  await pictures("3-mist-dawn", null);
  assert.deepEqual(await device(), before, "a trial night played to its dawn is kept nowhere: season, hill and record are as they were");
  out.mist = { over: misted, hitsAt, left: cleared.nightly.mist.left, moons: mistDawn.night.moons };

  // ---- night 4, the wind
  await trial(4);
  const four = await gong();
  assert.deepEqual([four.season.trait, four.round.banner], ["wind", "Nuit 4 · manche 1 sur 3 · le pied\n3"]);
  const calm = await state();
  assert.deepEqual([calm.nightly.wind.strength, calm.nightly.wind.push, calm.nightly.wind.gusting, calm.nightly.drawn.windy], [1.3, 0, false, false], "the round begins in a calm");
  // A blob thrown far up the hill in the calm, then the same one in a gust: the wind carries it aside.
  const far = await page.evaluate(() => window.__SLIME_LAB__.marmotAt(6));
  const throwFar = async () => {
    const count = (await state()).splats;
    await page.evaluate((at) => window.__SLIME_LAB__.throwAt(...at, 0), far);
    assert.ok((await until(`(lab) => lab.state().splats > ${count}`, 72 * 4)) > 0, "the blob lands");
    return landed();
  };
  const still = await throwFar();
  assert.ok((await until((lab) => lab.wind.gusting && Math.abs(lab.wind.push) > 0.9 * lab.wind.strength, 72 * 12)) > 0, "a gust rises");
  const gust = await state();
  assert.deepEqual([gust.nightly.drawn.windy, Math.sign(gust.nightly.wind.push)], [true, gust.nightly.wind.side], "its streaks are drawn, and it blows to its side");
  assert.ok(gust.nightly.drawn.streaks > 0.2, `bright enough to be seen: ${gust.nightly.drawn.streaks}`);
  await pictures("4-wind");
  // The slingshot's dotted path bends with it: each dot is where the wind would carry the shot.
  await page.evaluate(() => window.__SLIME_LAB__.slingAt(0, 1.6, -6));
  assert.ok((await until((lab) => lab.state().sling.path >= 20, 72)) >= 0, "the slingshot is drawn, and its path shows");
  const bent = await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    const dots = lab.sling.dots;
    return { push: lab.wind.push, xs: Array.from({ length: dots.count }, (_, index) => dots.instanceMatrix.array[index * 16 + 12]) };
  });
  bent.xs.forEach((x, index) => assert.ok(Math.abs(x - 0.5 * bent.push * ((index + 1) * 0.035) ** 2) < 1e-4, `dot ${index + 1} is ${x} m aside under a push of ${bent.push}`));
  assert.ok(Math.abs(bent.xs.at(-1)) > 0.2, `the end of the path is well aside: ${bent.xs.at(-1)}`);
  await view([0, 1.6, 0], [0, 1.5, -4]);
  await shot("slime-nights-4-wind-sling.png");
  await view(...DESK);
  await steps(72);
  assert.ok((await until((lab) => lab.wind.gusting && Math.abs(lab.wind.push) > 0.9 * lab.wind.strength, 72 * 12)) >= 0, "a gust blows");
  const side = (await state()).nightly.wind.side;
  const blown = await throwFar();
  const aside = blown[0] - still[0];
  assert.ok(Math.sign(aside) === side && Math.abs(aside) > 0.12 && Math.abs(aside) < 1.2, `the same throw lands ${aside.toFixed(2)} m aside, the way the wind blows`);
  // The wind drops with the round, and is not drawn in the pause.
  const windFoot = await playRound();
  await steps(72 * 3);
  const lull = await state();
  assert.deepEqual([lull.night.phase, lull.nightly.drawn.windy], ["pause", false]);
  assert.ok(Math.abs(lull.nightly.wind.push) < 0.01, `no wind between two rounds: ${lull.nightly.wind.push}`);
  assert.equal(lull.season.slate, `${HEAD}Nuit 4 sur 7 · manche 2 sur 3 : le flanc\n${NAMES[3]}\nLance sur le gong pour continuer`);
  await gong();
  assert.equal((await state()).nightly.wind.strength, 1.8, "it blows harder on the side of the hill");
  assert.deepEqual(await device(), before);
  out.wind = { still, blown, aside, side, bent: bent.xs.at(-1), foot: windFoot };

  // ---- night 5, the shy ones
  await trial(5);
  const five = await gong();
  assert.deepEqual([five.season.trait, five.round.banner], ["shy", "Nuit 5 · manche 1 sur 3 · le pied\n3"]);
  assert.ok((await until((lab) => lab.round.marmots.some((marmot) => marmot.peek > 0 && marmot.phase === "rising" && marmot.out >= 0.42), 72 * 6)) > 0, "a marmot peeks over the edge of its burrow");
  const peeking = await state();
  const shy = peeking.nightly.out[0];
  assert.deepEqual([peeking.nightly.out.length, shy.phase, shy.far, peeking.round.out[0].hittable], [1, "rising", 0.42, false], "under half out: slime cannot reach it yet");
  assert.ok(shy.peek > 0.8 && shy.peek < 1.4, `it will look for about a second: ${shy.peek}`);
  await near(shy.burrow);
  await shot("slime-nights-5-shy-peek.png");
  await pictures("5-shy-peek", null);
  // A blob thrown at it now goes by: nothing is hit, and nothing is lost.
  const splats = peeking.splats;
  await page.evaluate((index) => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.marmotAt(index), 0); }, shy.burrow);
  assert.ok((await until(`(lab) => lab.state().splats > ${splats}`, 72 * 2)) > 0, "the blob lands behind it");
  const missed = await state();
  assert.deepEqual([missed.round.hits, missed.round.score, missed.round.escaped], [0, 0, 0], "a blob too early hits nothing, and costs nothing");
  assert.ok((await until(`(lab) => lab.round.marmots[${shy.burrow}].phase === "out"`, 72 * 3)) > 0, "then it comes out");
  await near(shy.burrow);
  await shot("slime-nights-5-shy-out.png");
  await view(...DESK);
  assert.ok((await slimeOn(shy.burrow, PINK)) > 0, "and now slime reaches it");
  assert.deepEqual([(await state()).round.hits, (await state()).round.score], [1, 10]);
  const shyRound = await playRound();
  assert.ok(shyRound.peeked > 72 * 5, `marmots peek all through the round: ${shyRound.peeked} frames`);
  assert.deepEqual(await device(), before);
  out.shy = { burrow: shy.burrow, peek: shy.peek, round: shyRound };

  // ---- night 6, the colours
  const six = await trial(6);
  assert.deepEqual(six.nightly.pots.map((pot) => [pot.color, pot.ready]), [[GREEN, true], [PINK, true], [BLUE, true]], "the three pots are on the bench");
  await gong();
  assert.ok((await until((lab) => lab.round.marmots.some((marmot) => marmot.wish >= 0 && marmot.phase === "out"), 72 * 12)) > 0, "a marmot asks for a colour");
  const wishing = (await state()).nightly.out.find((marmot) => marmot.wish >= 0);
  assert.ok([GREEN, PINK, BLUE].includes(wishing.wish) && !wishing.golden);
  await near(wishing.burrow);
  await shot("slime-nights-6-wish.png");
  await pictures("6-wish", POTS, "pots");
  // Its colour: ten glows more, and a light more. The pot of a colour is the pot at that place on the bench.
  const lit = (await state()).hill.lit;
  const score = (await state()).round.score;
  assert.ok((await slimeOn(wishing.burrow, wishing.wish)) > 0, "slime of the colour it asked for");
  const granted = await state();
  assert.deepEqual([granted.round.score - score, granted.nightly.struck.granted, granted.nightly.struck.points], [20, true, 20], "the colour asked for: ten glows more");
  assert.equal(granted.hill.lit - lit, 2, "and one light more");
  assert.equal(granted.hill.lights[wishing.burrow].slice(-2), `${wishing.wish}${wishing.wish}`, "both in that colour");
  await steps(14);
  await near(wishing.burrow);
  await shot("slime-nights-6-wish-granted.png");
  await view(...DESK);
  // Another colour is still a marmot hit, for all its burrow is worth: a wish is never a demand.
  assert.ok((await until((lab) => lab.round.marmots.some((marmot, burrow) => marmot.wish >= 0 && lab.round.hittable(burrow) && marmot.phase === "out"), 72 * 20)) > 0, "another marmot asks for a colour");
  const other = (await state()).nightly.out.find((marmot) => marmot.wish >= 0 && marmot.phase === "out");
  const wrong = (other.wish + 1) % 3;
  const beforeOther = await state();
  assert.ok((await slimeOn(other.burrow, wrong)) > 0, "slime of another colour reaches it just the same");
  const plain = await state();
  assert.deepEqual([plain.round.score - beforeOther.round.score, plain.nightly.struck.granted, plain.round.hits - beforeOther.round.hits], [worth(other.burrow), false, 1], "what its burrow is worth, and a marmot hit");
  assert.equal(plain.hill.lit - beforeOther.hill.lit, 1, "its light comes on, in the colour it was given");
  assert.equal(plain.nightly.struck.burrow, other.burrow);
  // The rest of the round, each marmot given what it asks for.
  const wishRound = await playRound({ from: (marmot) => (marmot.wish >= 0 ? marmot.wish : undefined) });
  assert.ok(wishRound.wished >= 3, `marmots go on asking: ${wishRound.wished} of ${wishRound.thrown}`);
  assert.deepEqual(await device(), before);
  out.wish = { first: wishing, other, round: wishRound };

  // ---- night 7, the night of the Doyenne
  await trial(7);
  await pictures("7-doyenne-welcome", STONES, "stones");
  const seven = await gong();
  assert.deepEqual([seven.season.trait, seven.round.banner], ["elder", "Nuit 7 · manche 1 sur 3 · le pied\n3"]);
  const elder = { golden: [], thrown: [] };
  for (let stage = 0; stage < 2; stage++) {
    const played = await playRound();
    assert.equal(played.waited, false, "nobody waits in the first rounds of her night");
    elder.golden.push(played.golden);
    elder.thrown.push(played.thrown);
    await steps(72 * 2);
    if (stage === 0) assert.equal((await state()).season.slate, `${HEAD}Nuit 7 sur 7 · manche 2 sur 3 : le flanc\n${NAMES[6]}\nLance sur le gong pour continuer`);
    await gong();
  }
  // The last round, up to the moment its time is up.
  const ridge = await playRound({ stop: (lab) => lab.round.left <= 0 });
  elder.golden.push(ridge.golden);
  assert.ok(Math.max(...elder.golden) === 1, `the golden marmot is one animal: never two out together (${elder.golden})`);
  const timeUp = await state();
  assert.deepEqual([timeUp.round.phase, timeUp.round.left, timeUp.night.phase], ["playing", 0, "round"], "the round's time is up, and the night is not over");
  // Her three farewells: the foot of the hill, its side, its ridge. Each time she waits.
  const rows = [(burrow) => FOOT.includes(burrow), (burrow) => SIDE.includes(burrow), (burrow) => burrow > SIDE[1]];
  let scoreUp = 0;
  let hitsUp = 0;
  let escapedUp = 0;
  for (let bow = 1; bow <= 3; bow++) {
    assert.ok((await until(`(lab) => lab.round.marmots.some((marmot) => marmot.bow === ${bow} && marmot.phase === "out")`, 72 * 6)) > 0, `the Doyenne comes out, farewell ${bow}`);
    if (bow === 1) {
      // The last blobs of the round have landed: what the round came to before her farewells.
      assert.ok((await until((lab) => lab.state().flying === 0, 72 * 3)) >= 0);
      const up = await state();
      [scoreUp, hitsUp, escapedUp] = [up.round.score, up.round.hits, up.round.escaped];
    }
    const here = await state();
    const doyenne = here.nightly.out[0];
    assert.deepEqual([here.nightly.out.length, doyenne.bow, doyenne.golden, here.round.waiting, here.round.left], [1, bow, true, true, 0], "alone on the hill, golden, and she waits");
    assert.ok(rows[bow - 1](doyenne.burrow), `a row further up each time: burrow ${doyenne.burrow}`);
    assert.equal(here.round.banner, "Nuit 7 · manche 3 sur 3 · la crête\nLance de la slime sur la Doyenne", "the banner calls her by her name");
    // Twenty seconds without a throw: she is still there, and nothing was lost.
    await steps(72 * 20);
    const waited = await state();
    assert.deepEqual([waited.nightly.out.length, waited.nightly.out[0].burrow, waited.nightly.out[0].phase, waited.round.waiting, waited.round.escaped], [1, doyenne.burrow, "out", true, escapedUp], "she waits as long as it takes");
    await near(doyenne.burrow);
    await shot(`slime-nights-7-doyenne-${bow}.png`);
    await view(...STANDING);
    await shot(`slime-nights-7-doyenne-${bow}-standing.png`);
    if (bow === 3) {
      await view(...DESK);
      await shot("slime-nights-7-doyenne-3-desk.png");
    }
    await view(...DESK);
    assert.ok((await slimeOn(doyenne.burrow, bow % 3)) > 0, "slime reaches her");
    const given = await state();
    assert.deepEqual([given.round.score, given.round.hits, given.nightly.struck.bow, given.nightly.struck.last, given.nightly.bows], [scoreUp + bow * GOLDEN, hitsUp + bow, bow, bow === 3, bow], `farewell ${bow}: fifty glows`);
    if (bow === 3) {
      await steps(10);
      await near(doyenne.burrow);
      await shot("slime-nights-7-doyenne-last.png");
      await view(...DESK);
    }
  }
  assert.ok((await until((lab) => lab.night.phase === "dawn", 72 * 6)) > 0, "after her last farewell the dawn comes");
  await steps(72 * 2);
  const last = await state();
  assert.deepEqual([last.round.escaped, last.night.phase, last.season.complete, last.season.nights[6]], [escapedUp, "dawn", true, last.night.moons], "nobody was missed for her sake, and the seventh night is played");
  assert.equal(last.night.moons, moonsOf(last.night.hits, last.night.out));
  assert.equal(last.season.slate.split("\n").at(-1), "Les sept nuits sont veillées · le gong rejoue la nuit 1", "the season is watched through");
  await pictures("7-doyenne-dawn", null);
  assert.deepEqual(await device(), before, "the Doyenne's night as a trial is kept nowhere either");
  out.elder = { ...elder, score: last.round.score, moons: last.night.moons, hits: last.night.hits, came: last.night.out };

  // ================================================================ the address, the cost, the lab
  // ---- what the address changes for a trial in the headset
  await trial(4, "&vent=0");
  await gong();
  await steps(72 * 12);
  const windless = await state();
  assert.deepEqual([windless.nightly.wind.strength, windless.nightly.wind.push, windless.nightly.drawn.windy], [0, 0, false], "?vent=0: the windy night without its wind");
  await trial(4, "&vent=4.6");
  await gong();
  assert.ok(Math.abs((await state()).nightly.wind.strength - 2.6) < 1e-9, "?vent=4.6 is the last round's push: the first round follows in step");
  await trial(2, "&jumelles=0");
  await gong();
  const lone = await playRound({ stop: (lab) => lab.round.left < 25 });
  assert.equal(lone.twins, 0, "?jumelles=0: a night of twins without a twin");
  const moved = await trial(2, "&pot3=0.2,-0.5");
  assert.deepEqual(moved.nightly.pots[2].at, [0.2, -0.5], "?pot3= stands the third pot elsewhere on the bench");
  assert.deepEqual((await open(`${PAGE}?nuit=8`)).season.trial, null, "?nuit=8 is no night of the season: the device's own game");
  assert.deepEqual(await device(), before);

  // ---- what the nights add to a frame
  /** What a frame costs with night `number` as a trial, seen by a standing player: before its gong, or half way through its first countdown, the field cleared and nobody out yet. */
  const costOf = async (number, counting, look = STANDING) => {
    await trial(number);
    if (counting) {
      await page.keyboard.press("Enter");
      await steps(100);
      assert.deepEqual([(await state()).round.phase, (await state()).round.fieldClear, (await state()).round.out.length], ["countdown", true, 0]);
    }
    await view(...look);
    const cost = await calls();
    await view(...DESK);
    return cost;
  };
  // The third pot: a night-1 trial has none, a night-2 trial has it, both before the gong under a
  // dark hill. Looking at the pots it is seven draw calls: its bowl, its stump, its slime, three
  // drops and its light. Looking at the slab, as a standing player does, the bench is under the view
  // and only one of the seven is still within its bounds.
  out.calls.potsOne = await costOf(1, false, POTS);
  out.calls.potsTwo = await costOf(2, false, POTS);
  assert.equal(out.calls.potsTwo - out.calls.potsOne, 7, `the third pot costs seven draw calls when it is looked at: ${JSON.stringify(out.calls)}`);
  out.calls.idleOne = await costOf(1, false);
  out.calls.idleTwo = await costOf(2, false);
  assert.equal(out.calls.idleTwo - out.calls.idleOne, 1, `and one from where a standing player looks at the slab: ${JSON.stringify(out.calls)}`);
  // The mist: one draw call while it shows. The wind: nothing while it does not blow, and its
  // streaks are one mesh. The other nights add nothing to a frame but their marmots' own looks.
  for (const number of [2, 3, 4, 5, 6, 7]) out.calls[`countdown${number}`] = await costOf(number, true);
  assert.equal((await state()).nightly.drawn.misty, false, "no mist on the seventh night");
  assert.equal(out.calls.countdown3 - out.calls.countdown2, 1, `the mist costs one draw call: ${JSON.stringify(out.calls)}`);
  for (const number of [4, 5, 6, 7]) assert.equal(out.calls[`countdown${number}`], out.calls.countdown2, `night ${number} costs a frame what the second does: ${JSON.stringify(out.calls)}`);
  assert.deepEqual(await page.evaluate(() => window.__SLIME_LAB__.weather.group.children.map((child) => [child.name, child.isInstancedMesh])), [["Weather.Mist", true], ["Weather.Wind", true]], "the mist and the wind are one instanced mesh each");

  // ---- the lab, on the same device: no third pot, no weather, no trial
  const lab = await open("slime-lab.html?nuit=3&vent=4");
  assert.equal(lab.nightly, undefined, "the lab has no nights of the season");
  assert.equal(lab.season, undefined);
  assert.deepEqual(await page.evaluate(() => { const lab = window.__SLIME_LAB__; return [lab.third, lab.weather, lab.clearing, lab.world.pots.length, lab.world.pots.every((pot) => pot.ready)]; }), [null, null, null, 2, true], "two pots, and nothing of the game's");
  assert.equal(lab.hill.kept, true, "?nuit= is the game's: the lab's hill is its own, kept as it was");
  await page.keyboard.press("Enter");
  assert.ok((await until((lab) => lab.round.phase === "playing", 72 * 5)) > 0);
  await steps(72 * 8);
  assert.deepEqual(await page.evaluate(() => { const lab = window.__SLIME_LAB__; return [lab.wind.strength, lab.wind.push, lab.round.tuning.twins, lab.round.tuning.peek, lab.round.tuning.wishes, lab.round.tuning.farewell]; }), [0, 0, 0, 0, 0, 0], "its round has no wind and none of the nights' ways");
  const labKept = await device();
  for (const key of Object.keys(before)) assert.equal(labKept[key], before[key], `the lab leaves the game's ${key} alone`);

  out.contextLosses = (await drawing()).losses;
  assert.deepEqual(outside, [], `no outside requests: ${outside.join(", ")}`);
  assert.deepEqual(sent, [], `nothing is sent anywhere: ${sent.join(", ")}`);
  assert.deepEqual(errors, [], `no console errors: ${errors.join(" | ")}`);
  writeFileSync(path.join(ART, "slime-nights.json"), JSON.stringify(out, null, 2));
  console.log("slime nights smoke OK", JSON.stringify({
    first: `${first.glows} lueurs, ${first.moons} lune(s)`, twins: out.twins.pair, mist: `${out.mist.hitsAt} touchées, reste ${out.mist.left.toFixed(2)}`,
    wind: `${out.wind.aside.toFixed(2)} m de côté`, shy: `${out.shy.peek.toFixed(2)} s`, wish: out.wish.first.wish, elder: `${out.elder.score} lueurs, ${out.elder.moons} lune(s)`, calls: out.calls, shots: out.shots.length,
  }));
} finally {
  await browser.close();
}
