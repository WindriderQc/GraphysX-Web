import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SMOKE_TIMEOUT, applySmokeTimeout, launchSmokeBrowser } from "./smoke-harness.mjs";

// "Slime et Marmottes", the four subjects of the night class, as a desktop browser meets them: the
// four lanterns the lantern of knowledge brings out, a seeded lesson by list in sciences, in English
// and in French with placards of pictures and of words, the star a placard lights once it was right
// at the first throw twice running, the sky that keeps it through a reload and pales at dawn, and
// what the page tells the parent. The lesson itself (a wrong colour, a placard left alone, leaving,
// the level that moves) is scripts/smoke-slime-lesson.mjs, played in maths; the lists, the rules of
// the stars and the parent's words are checked without a browser in test/slime-lab-lists.test.mjs,
// test/slime-lab-constellations.test.mjs and test/slime-lab-subjects.test.mjs.
// Everything here is played with the mouse stand-in, frames stepped by hand. Headless Chromium has
// no immersive VR and its own fonts: nothing here says whether the Quest's browser draws the
// pictures in colour, whether a word can be read in a headset from 4.9 m, or whether a constellation
// reads as one in the sky. The trial board (?planche=images) and the trial skies (?ciel=) are there
// for a person in the headset to say.

const BASE = (process.env.SMOKE_BASE || "http://127.0.0.1:4173/").replace(/\/?$/, "/");
const ART = process.env.SMOKE_ARTIFACTS || path.resolve("output/smoke");
mkdirSync(ART, { recursive: true });
const origin = new URL(BASE).origin;
const PAGE = "slime-et-marmottes.html";
/** What the class keeps on the device: a notebook a subject (the one of maths under the key it always had), and the sky. */
const LESSON_KEY = "graphysx.slime-et-marmottes.lesson";
const STARS_KEY = "graphysx.slime-et-marmottes.stars";
const SUBJECTS = ["maths", "sciences", "anglais", "francais"];
const bookOf = (subject) => (subject === "maths" ? LESSON_KEY : `${LESSON_KEY}.${subject}`);
/** What the night keeps, which the class never writes. */
const NIGHT_KEYS = ["graphysx.slime-et-marmottes.season", "graphysx.slime-et-marmottes.hill", "graphysx.slime-et-marmottes.night.45"];
const GREEN = 0;
const PINK = 1;
/** The lanterns of the subjects, from the left. */
const [MATHS, SCIENCES, ANGLAIS, FRANCAIS] = [0, 1, 2, 3];
/** The lessons of seed 7, as lesson.ts deals them from the lists: living or not, the word under its picture or another's, le or la. */
const LIVING = ["🚀 fusée", "🏠 maison", "🐢 tortue", "🐞 coccinelle", "🐌 escargot", "🚗 auto", "🐝 abeille", "🐦 oiseau", "🔑 clé", "🐜 fourmi", "🔨 marteau", "🌙 lune"];
const ALIVE = ["tortue", "coccinelle", "escargot", "abeille", "oiseau", "fourmi"];
const MATCH = ["🐸 duck", "🍌 apple", "🍌 banana", "👟 shoe", "🐸 frog", "🐱 dog", "🐷 pig", "🐮 cow", "🌷 tree", "🥚 egg", "🌙 sun", "🚌 car"];
const NAMED = { "🐸": "frog", "🍌": "banana", "👟": "shoe", "🐱": "cat", "🐷": "pig", "🐮": "cow", "🌷": "flower", "🥚": "egg", "🌙": "moon", "🚌": "bus" };
/** The placard this journey answers with the wrong colour first, in both lessons of English: a banana called an apple. */
const MISSED = "🍌 apple";

const errors = [];
const outside = [];
const sent = [];
const browser = await launchSmokeBrowser();
const out = { shots: [], calls: {} };
try {
  // One page for the whole journey: what the device keeps is the point.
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
  const kept = (key) => page.evaluate((name) => window.localStorage.getItem(name), key);
  const books = async () => Promise.all(SUBJECTS.map((subject) => kept(bookOf(subject))));
  const view = (eye, target) => page.evaluate(([from, to]) => {
    const { camera } = window.__SLIME_LAB__;
    camera.position.set(...from);
    camera.lookAt(...to);
    camera.updateMatrixWorld(true);
  }, [eye, target]);
  const drawing = () => page.evaluate(() => ({ lost: document.querySelector("#lab").getContext("webgl2").isContextLost(), losses: window.__contextLosses }));
  /** A picture of the page as it is. `bare` leaves the page's notices out of it: a player in the headset has none. */
  const shot = async (name, bare = true) => {
    for (let attempt = 0; ; attempt++) {
      await page.waitForFunction(() => !document.querySelector("#lab").getContext("webgl2").isContextLost(), null, { timeout: SMOKE_TIMEOUT });
      const before = await drawing();
      await page.evaluate((hidden) => { for (const id of ["#panel", "#recap"]) document.querySelector(id).style.visibility = hidden ? "hidden" : ""; }, bare);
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
  /** Open a page of this site on this device, frames stepped by hand from then on, every lesson dealt from seed 7. */
  const open = async (address) => {
    await page.goto(`${BASE}${address}`, { waitUntil: "domcontentloaded", timeout: SMOKE_TIMEOUT });
    await page.waitForFunction(() => !!window.__SLIME_LAB__ && JSON.parse(window.render_game_to_text()).time > 0.3, null, { timeout: SMOKE_TIMEOUT });
    await page.evaluate(() => { window.__SLIME_LAB__.manual(true); window.__SLIME_LAB__.seedRounds(7); });
    return state();
  };
  const steps = (frames) => page.evaluate((count) => { for (let frame = 0; frame < count; frame++) window.__SLIME_LAB__.step(1 / 72); }, frames);
  /** Step until the class is in this phase, then two frames more for the slab and the banner. The frames it took, or -1 after `most`. */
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
  /** Step until the four lanterns hang and slime on one is an answer. The frames it took, or -1 after three seconds. */
  const untilHung = () => page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    for (let frame = 0; frame <= 72 * 3; frame++) {
      if (lab.school.choosing) return frame;
      lab.step(1 / 72);
    }
    return -1;
  });
  const throwAtLantern = (pot = GREEN) => page.evaluate((from) => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.school.lantern.face.centre.toArray(), from); }, pot);
  const throwAtSubject = (subject, pot) => page.evaluate(([index, from]) => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.school.garland.lanterns[index].face.centre.toArray(), from); }, [subject, pot]);
  const throwAtSprout = (sprout, pot) => page.evaluate(([index, from]) => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.school.sprouts.ball(index).centre.toArray(), from); }, [sprout, pot]);
  /** To the far right of the hill, clear of the slab, of the lanterns and of every burrow: it answers nothing. */
  const throwAway = (pot) => page.evaluate((from) => window.__SLIME_LAB__.throwAt(4.6, 0.3, -5.2, from), pot);
  /** Slime on the lantern of knowledge, then, once its four lanterns hang, on the one of this subject. */
  const openClass = async (subject, pot = GREEN) => {
    await throwAtLantern(pot);
    assert.ok((await untilPhase("choosing", 72 * 3)) > 0, "the blob reaches the lantern of knowledge and the class asks the subject");
    assert.ok((await untilHung()) >= 0, "the four lanterns come out");
    await throwAtSubject(subject, pot);
  };
  /** Step until a young marmot waits with its placard, and return it as the state tells it. Null if the lesson ended first. */
  const nextPupil = (most = 72 * 40) => page.evaluate((limit) => {
    const lab = window.__SLIME_LAB__;
    for (let frame = 0; frame <= limit; frame++) {
      const school = lab.school.state();
      if (school.phase !== "lesson") return null;
      const pupil = school.pupils.find((one) => one.phase === "out" && one.hittable);
      if (pupil) return pupil;
      lab.step(1 / 72);
    }
    throw new Error("no marmot came out with a placard");
  }, most);
  /** Slime from this pot to the marmot of this burrow; then step until the lesson has heard it, and two frames more. The frames it took, or -1. */
  const slimeOn = (burrow, pot) => page.evaluate(([index, from]) => {
    const lab = window.__SLIME_LAB__;
    const before = lab.school.state();
    const was = before.pupils.find((one) => one.burrow === index)?.wrong ?? 0;
    lab.throwAt(...lab.marmotAt(index), from);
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
  /** What the page tells the parent, as it is written: a line an element, and the lines of a rule together. */
  const told = () => page.evaluate(() => {
    const box = document.querySelector("#recap-told");
    return {
      empty: box.dataset.empty,
      open: document.querySelector("#recap details").open,
      title: document.querySelector("#recap summary").textContent.trim(),
      lines: [...box.children].map((part) => (part.classList.contains("rule") ? [part.dataset.rule, ...[...part.children].map((line) => line.textContent)] : part.textContent)),
    };
  });
  /** The desktop camera; a standing player's eyes on the slab; and on a place in the sky, given as sky.ts and constellations.ts give it. */
  const DESK = [[0, 1.66, 0.75], [0, 1.05, -3.2]];
  const STANDING = [[0, 1.6, 0], [0, 1.2, -3.3]];
  const skyward = (turn, rise) => {
    const [t, r] = [(turn * Math.PI) / 180, (rise * Math.PI) / 180];
    return [[0, 1.6, 0], [Math.sin(t) * Math.cos(r) * 100, 1.6 + Math.sin(r) * 100, -Math.cos(t) * Math.cos(r) * 100]];
  };
  const NEAR = [0, 1, 2];
  const WELCOME = "Slime et Marmottes\nLance sur le gong pour veiller";
  const IDLE_SLATE = "Slime et Marmottes\nLa Veillée\nLance de la slime sur le gong doré\nLa première des 7 nuits commence";
  const INTRO = "Ce que la classe de la nuit a vu passer sur cet appareil.";
  const NOTE = "Tout reste sur cet appareil : aucun compte, aucun envoi, aucun nom.";
  /** Nothing the page says of a child to its parent is a mark, a count of mistakes or a word for one. A rule's own question and pots ("Vrai ou faux ?") are shown as they are. */
  const GENTLE = /faux|fausse|erreur|faute|raté|échec|échou|perdu|mauvais|\d\s*\/\s*\d|%|\bnote\b|\bpoints?\b|moyenne|retard|difficult|faible/i;
  const notebook = (level, finished = [0, 0], strong = 0, weak = 0) => JSON.stringify({ v: 1, level, finished, strong, weak });
  const plural = (count, one, many) => `${count} ${count > 1 ? many : one}`;

  // What this journey knows of each placard it answered, kept as constellations.ts keeps it: a star
  // once it was right at the first throw twice running.
  const marks = new Map();
  const starsOf = (rule) => [...marks.values()].filter((mark) => mark.rule === rule && mark.star).length;
  const heard = (rule, card, wrongs) => {
    const mark = marks.get(`${rule}|${card}`) ?? { rule, card, seen: 0, missed: 0, run: 0, star: false };
    marks.set(`${rule}|${card}`, mark);
    mark.seen++;
    mark.missed += Number(wrongs > 0);
    mark.run = wrongs > 0 ? 0 : mark.run + 1;
    const lit = !mark.star && mark.run >= 2;
    mark.star ||= lit;
    return lit;
  };
  /** The wrong colour first for the placard this journey misses, the first time a lesson shows it. */
  const missOnce = () => {
    let done = false;
    return (card) => {
      if (card !== MISSED || done) return 0;
      done = true;
      return 1;
    };
  };
  const where = (burrow) => (NEAR.includes(burrow) ? "near" : "side");
  const pictured = new Set();
  const picture = async (kind, pupil) => {
    const name = `${kind}-${where(pupil.burrow)}`;
    if (pictured.has(name)) return;
    pictured.add(name);
    await view(...STANDING);
    await shot(`slime-subjects-placard-${name}.png`);
    await view(...DESK);
  };
  /**
   * Play the lesson that has just started to its end. Each placard gets `wrongFor(card)` wrong
   * colours before the right one; `kind` is what its placards must be, pictured near and at the
   * side; `potFor` is the rule worked out here. Returns the placards answered and the stars lit, in order.
   */
  const playLesson = async (rule, { kind, potFor, wrongFor = () => 0, trial = false }) => {
    const played = [];
    const lit = [];
    for (let guard = 0; guard < 30; guard++) {
      const pupil = await nextPupil();
      if (!pupil) break;
      if (potFor) assert.equal(pupil.answer, potFor(pupil.card), `the pot that answers ${pupil.card}`);
      const board = (await state()).school.placards.find((one) => one.burrow === pupil.burrow);
      assert.deepEqual([board.text, board.kind, board.edge], [pupil.card, kind, ""], `the marmot of burrow ${pupil.burrow} holds a placard of this kind`);
      await picture(kind, pupil);
      const wrongs = wrongFor(pupil.card);
      for (let wrong = 0; wrong < wrongs; wrong++) assert.ok((await slimeOn(pupil.burrow, 1 - pupil.answer)) > 0, `slime of the other colour reaches the marmot of burrow ${pupil.burrow}`);
      assert.ok((await slimeOn(pupil.burrow, pupil.answer)) > 0, `slime reaches the marmot of burrow ${pupil.burrow}`);
      const star = (await state()).school.sky.star;
      if (!trial && heard(rule, pupil.card, wrongs)) {
        assert.deepEqual([star?.rule, star?.unit], [rule, starsOf(rule) - 1], `"${pupil.card}", right at the first throw twice running, lights the next star of its constellation`);
        lit.push(pupil.card);
      } else {
        assert.equal(star, null, `"${pupil.card}" lights nothing this time`);
      }
      played.push(pupil.card);
    }
    await steps(72 * 2);
    return { played, lit };
  };

  // ---- arriving: nothing hangs, nothing is known, and the page has a closed word for the parent
  const idle = await open(PAGE);
  assert.equal(idle.mode, "desktop");
  assert.deepEqual([idle.school.phase, idle.school.subject, idle.school.rule], ["closed", "maths", null]);
  assert.deepEqual(Object.entries(idle.school.subjects).map(([subject, book]) => [subject, book.level, book.next]), SUBJECTS.map((subject) => [subject, null, null]), "four subjects, and no level in any of them yet");
  assert.deepEqual([idle.school.garland.out, idle.school.garland.asking, idle.school.garland.picked, idle.school.garland.subjects], [0, false, -1, SUBJECTS], "the four lanterns are in the hill");
  assert.deepEqual([idle.school.sky.lit, idle.school.sky.room, idle.school.sky.star, idle.school.sky.kept], [0, 210, null, true], "a dark sky with room for 210 stars: twelve a rule, eight and ten for the two smallest of maths");
  assert.deepEqual([idle.school.sky.drawn.lit, idle.school.sky.drawn.faint, idle.school.sky.drawn.lines, idle.school.sky.drawn.calls], [0, 0, 0, 0], "and nothing of it is drawn");
  assert.equal(idle.school.sky.drawn.figures.length, 18, "one constellation a rule");
  assert.ok(!idle.school.pictures, "no trial board unless the address asks for it");
  assert.deepEqual([idle.round.banner, idle.season.slate], [WELCOME, IDLE_SLATE], "the welcome is the night's");
  assert.deepEqual([await kept(STARS_KEY), await books()], [null, [null, null, null, null]], "nothing is kept yet");
  const unopened = await told();
  assert.deepEqual([unopened.title, unopened.open, unopened.empty], ["Pour le parent", false, "true"], "a closed word for the parent, with nothing to tell yet");
  assert.deepEqual(unopened.lines, ["La classe de la nuit n’a pas encore été ouverte sur cet appareil.", NOTE]);
  const chrome = await page.evaluate(() => {
    const panel = document.querySelector("#panel");
    const recap = document.querySelector("#recap");
    const [a, b] = [panel.getBoundingClientRect(), recap.getBoundingClientRect()];
    return {
      words: panel.textContent.replace(/\s+/g, " "),
      fits: panel.scrollHeight <= panel.clientHeight,
      asked: recap.querySelectorAll("input, select, textarea, button, form, a").length,
      apart: !panel.contains(recap) && (b.left >= a.right || b.top >= a.bottom),
      shown: b.width > 0 && b.right <= innerWidth && b.top >= 0,
    };
  });
  assert.match(chrome.words, /quatre lanternes sortent, maths, sciences, anglais, français\. Lance sur l’une d’elles/, "the page says what the lantern brings out");
  assert.match(chrome.words, /réussie du premier coup, deux fois de suite, allume une étoile/, "and what lights a star");
  assert.deepEqual([chrome.fits, chrome.apart, chrome.shown], [true, true, true], "the whole panel still shows at 720 px, and the parent's word beside it");
  assert.equal(chrome.asked, 0, "the parent's word asks for nothing: no name, no account, no field, no link");
  out.calls.welcome = await calls();
  await shot("slime-subjects-welcome.png", false);

  // ---- the lantern of knowledge brings four lanterns out, one a subject, and sends them back
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.chooseSubject(1)), false, "no lantern to choose before the class opens");
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.strikeLantern()), true, "the lantern of knowledge opens the class");
  const hung = await untilHung();
  assert.ok(hung > 0 && hung < 72, `the four lanterns come out in under a second: ${hung} frames`);
  out.calls.lanterns = await calls();
  assert.equal(out.calls.lanterns - out.calls.welcome, 9, "four paper lanterns and the line they hang on: nine draw calls while they are out");
  const choosing = await state();
  assert.deepEqual([choosing.school.phase, choosing.school.garland.asking, choosing.school.garland.picked, choosing.school.garland.out > 0.8], ["choosing", true, -1, true]);
  assert.equal(choosing.round.banner, "La classe de la nuit\nQuelle matière ? Lance sur une lanterne");
  assert.equal(choosing.season.slate, "La classe de la nuit\nLance sur une lanterne", "two lines at the top of the slab: the lanterns hang in front of the rest");
  assert.deepEqual([choosing.night.phase, choosing.round.fieldClear, choosing.season.stones.standing], ["idle", false, true], "no night began: the discs, the gong and the stones stand");
  const lanterns = choosing.school.garland.centres;
  assert.equal(lanterns.length, 4);
  lanterns.forEach((centre, index) => {
    if (index) assert.ok(centre[0] - lanterns[index - 1][0] > 2 * choosing.school.garland.radius + 0.15, `lantern ${index} hangs clear of the one on its left: ${centre} after ${lanterns[index - 1]}`);
  });
  assert.ok(Math.abs(lanterns[0][0] + lanterns[3][0]) < 0.01 && Math.abs(lanterns[1][0] + lanterns[2][0]) < 0.01, "the line is centred on the slab");
  assert.deepEqual([await inView(STANDING, lanterns), await inView(DESK, lanterns)], [[true, true, true, true], [true, true, true, true]], "all four are in view, standing in the headset or at the desk");
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.strikeLantern()), false, "what opened the class is not what closes it");
  await steps(72 * 1.5);
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.strikeLantern()), true, "slime on the lantern of knowledge again sends the four back");
  await steps(72);
  const shut = await state();
  assert.deepEqual([shut.school.phase, shut.school.garland.out, shut.round.banner, shut.season.slate], ["closed", 0, WELCOME, IDLE_SLATE], "and the clearing is itself again");
  assert.equal(await calls(), out.calls.welcome, "gone, they cost nothing");
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.chooseSubject(1)), false, "a lantern in the hill answers nothing");
  assert.deepEqual([await kept(STARS_KEY), await books()], [null, [null, null, null, null]], "looking at the lanterns keeps nothing");

  // ---- with slime this time: a blob that misses chooses nothing
  await throwAtLantern(GREEN);
  assert.ok((await untilPhase("choosing", 72 * 3)) > 0, "the blob reaches the lantern and the four come out");
  assert.ok((await untilHung()) > 0);
  await steps(30);
  await view(...STANDING);
  await shot("slime-subjects-lanterns.png");
  await view(...DESK);
  await shot("slime-subjects-lanterns-desk.png", false);
  await throwAway(PINK);
  await steps(72);
  assert.deepEqual([(await state()).school.phase, (await state()).school.garland.picked], ["choosing", -1], "slime that lands elsewhere chooses no subject");

  // ---- sciences, the first time: the age is asked once, for the whole class
  await throwAtSubject(SCIENCES, PINK);
  assert.ok((await untilPhase("asking", 72 * 3)) > 0, "the blob reaches the lantern of sciences and the class asks the level");
  await steps(72);
  const asking = await state();
  assert.deepEqual([asking.school.subject, asking.school.garland.picked, asking.school.garland.asking, asking.school.garland.out], ["sciences", SCIENCES, false, 0], "sciences is chosen, and the line went back down");
  assert.equal(asking.round.banner, "La classe de la nuit\nPetit ou grand ? Lance sur un champignon");
  assert.deepEqual([asking.school.sprouts.asking, await books()], [true, [null, null, null, null]], "the two mushrooms ask, and nothing is kept before the answer");
  await throwAtSprout(0, GREEN);
  assert.ok((await untilPhase("lesson", 72 * 3)) > 0, "the blob reaches the small mushroom and the lesson starts");
  const living = await state();
  assert.deepEqual([living.school.subject, living.school.taught, living.school.rule, living.school.title, living.school.pots], ["sciences", "sciences", "vivant", "Vivant ou non vivant ?", "Vert : vivant · Rose : non vivant"]);
  assert.equal(living.round.banner, "La classe de la nuit · sciences · 5 à 7 ans\nVivant ou non vivant ?", "the banner says the class, the subject, the ages and the rule");
  assert.equal(living.season.slate, "Vert : vivant · Rose : non vivant\nLance la bonne couleur sur la pancarte\n[0 sur 12]");
  assert.deepEqual(living.school.ahead, LIVING, "a seeded lesson: the same twelve placards every run");
  assert.deepEqual(await books(), [notebook(0), notebook(0), notebook(0), notebook(0)], "the level is kept at once, for the four subjects: it is asked once");
  await steps(72 * 3);
  const seated = await state();
  assert.deepEqual([seated.round.fieldClear, seated.season.stones.standing, seated.school.signs.raised, seated.school.signs.words], [true, false, 1, ["vivant", "non vivant"]], "the clearing made room, and a sign behind each pot says what it means");
  const shown = await nextPupil();
  const [board] = (await state()).school.placards;
  assert.deepEqual([shown.card, board.burrow, board.text, board.kind], [LIVING[0], shown.burrow, LIVING[0], "picture"], "the first marmot brings a picture with its word");
  assert.ok(board.width > 0.4 && board.height > 0.3, `a placard big enough to read: ${board.width.toFixed(2)} m by ${board.height.toFixed(2)} m`);
  assert.deepEqual(await inView(STANDING, [board.at]), [true], "in view of a standing player");
  const first = await playLesson("vivant", { kind: "picture", potFor: (card) => (ALIVE.includes(card.split(" ")[1]) ? GREEN : PINK) });
  assert.deepEqual([first.played, first.lit], [LIVING, []], "twelve placards right at the first throw, once: no star yet");
  const learnt = await state();
  assert.deepEqual([learnt.school.phase, learnt.school.ended.rule, learnt.school.ended.answered, learnt.school.ended.first, learnt.school.ended.stars, learnt.school.ended.moved], ["summary", "vivant", 12, 12, 0, 0]);
  assert.equal(learnt.round.banner, "Bravo ! La leçon est finie\nLa lanterne rouvre la classe · le gong ouvre la nuit");
  assert.equal(learnt.season.slate, `Vivant ou non vivant ?\nVert : vivant · Rose : non vivant\n[${LIVING.filter((card) => ALIVE.includes(card.split(" ")[1])).join(", ")} | ${LIVING.filter((card) => !ALIVE.includes(card.split(" ")[1])).join(", ")}]\n12 pancartes rangées`, "the slab shows the two heaps, pictures and words");
  assert.deepEqual(await books(), [notebook(0), notebook(0, [1, 0], 1), notebook(0), notebook(0)], "the notebook of sciences counts a lesson, and the three others are as they were");
  assert.deepEqual([learnt.school.subjects.sciences.next, learnt.school.subjects.maths.next], ["flotte", "points-5"], "sciences goes on to its next rule; maths has not moved");
  // The sky knows the rule was played: its constellation shows faint, with no star on yet.
  const begun = learnt.school.sky.drawn;
  assert.deepEqual([learnt.school.sky.lit, begun.lit, begun.faint, begun.lines, begun.calls], [0, 0, 12, 0, 1]);
  assert.deepEqual(begun.figures.filter((figure) => figure.begun).map((figure) => [figure.rule, figure.lit, figure.room]), [["vivant", 0, 12]]);
  const seen = JSON.parse(await kept(STARS_KEY));
  assert.deepEqual([seen.v, Object.keys(seen.rules), seen.rules.vivant.lessons, seen.rules.vivant.known], [1, ["vivant"], 1, []], "the device keeps what was seen");
  assert.deepEqual(Object.entries(seen.rules.vivant.marks), LIVING.map((card) => [card.split(" ")[1], [1, 0, 1]]), "each placard seen once, never missed, right once running");
  const after1 = await told();
  assert.deepEqual([after1.empty, after1.lines], ["false", [
    INTRO,
    "1 règle jouée · 0 étoile allumée dans le ciel",
    "Sciences",
    ["vivant", "Vivant ou non vivant ?", "« 🐱 chat » : vivant · « ⚽ ballon » : non vivant", "1 leçon terminée · 12 pancartes rangées · 0 étoile allumée sur 12"],
    NOTE,
  ]], "the parent's word follows the lesson that has just ended");
  for (const key of NIGHT_KEYS) assert.equal(await kept(key), null, `a lesson writes nothing of the night's: ${key}`);
  await view(...STANDING);
  await shot("slime-subjects-summary.png");
  await view(...DESK);

  // ---- English: no question of age; the same rule twice, and the second time the stars come on
  const matches = (card) => { const [emoji, word] = card.split(" "); return NAMED[emoji] === word ? GREEN : PINK; };
  const english = async () => {
    await openClass(ANGLAIS, GREEN);
    assert.ok((await untilPhase("lesson", 72 * 3)) > 0, "no question of age this time: the lesson of English starts");
    const started = await state();
    assert.deepEqual([started.school.subject, started.school.rule, started.school.pots, started.school.sprouts.grown], ["anglais", "image-mot", "Vert : oui · Rose : non", 0]);
    assert.equal(started.round.banner, "La classe de la nuit · anglais · 5 à 7 ans\nLe mot va avec l'image ?");
    assert.deepEqual(started.school.ahead, MATCH, "the small ones have one rule of English: the same seed deals the same lesson again");
  };
  await english();
  const once = await playLesson("image-mot", { kind: "picture", potFor: matches, wrongFor: missOnce() });
  out.english = once.played;
  // The banana called an apple took a second throw: it is shown again later in the lesson, and the
  // last placard of the deal waits for another lesson.
  assert.deepEqual([once.played.length, once.played.filter((card) => card === MISSED).length, once.played.includes(MATCH[11]), once.lit], [12, 2, false, []], "the placard that needed a second throw comes back; and once right is not yet a star");
  assert.deepEqual(new Set(once.played), new Set(MATCH.slice(0, 11)));
  assert.deepEqual([(await state()).school.ended.stars, (await state()).school.sky.lit], [0, 0]);
  await english();
  // The first placard of the lesson is right at the first throw for the second time: its star comes on, and is kept at once.
  const starter = await nextPupil();
  assert.equal(starter.card, MATCH[0]);
  assert.ok((await slimeOn(starter.burrow, starter.answer)) > 0);
  assert.equal(heard("image-mot", starter.card, 0), true);
  const starred = await state();
  assert.deepEqual([starred.school.sky.star.rule, starred.school.sky.star.unit, starred.school.sky.lit], ["image-mot", 0, 1], "a star of the constellation of its rule");
  assert.deepEqual([starred.school.sky.drawn.lit, starred.school.sky.drawn.flaring, starred.school.sky.drawn.calls], [1, 1, 1], "it is drawn, and flares as it comes on");
  assert.equal(JSON.parse(await kept(STARS_KEY)).rules["image-mot"].known.length, 1, "and the device has it already");
  assert.deepEqual([starred.round.banner, starred.night.glows, starred.hill.lit], ["La classe de la nuit · anglais · 5 à 7 ans\nLe mot va avec l'image ?", 0, 0], "the sky shows what is known; the hill, what was played: nothing is lit on it");
  const figure = starred.school.sky.drawn.figures.find((one) => one.rule === "image-mot");
  await view(...skyward(figure.turn, figure.rise));
  await shot("slime-subjects-star.png");
  await view(...DESK);
  const twice = await playLesson("image-mot", { kind: "picture", potFor: matches, wrongFor: missOnce() });
  const known = starsOf("image-mot");
  assert.deepEqual([twice.lit.length + 1, known], [10, 10], "ten of its twelve placards were right at once in both lessons: ten stars. The one missed twice and the one not shown have none");
  const spoken = await state();
  assert.deepEqual([spoken.school.ended.stars, spoken.school.sky.lit, spoken.school.sky.drawn.lit, spoken.school.sky.drawn.faint], [10, 10, 10, 14], "the lesson lit ten stars; two of English and the twelve of sciences wait, faint");
  assert.deepEqual([spoken.school.sky.drawn.lines, spoken.school.sky.drawn.calls], [9, 2], "lit stars are joined as they come: nine lines for ten stars, in one more draw call");
  assert.equal(await kept(bookOf("anglais")), notebook(0, [2, 0], 2), "two lessons of English, eleven placards of twelve right at once in each: strong ones, as lesson.ts counts them");

  // ---- French: le or la, pictures again
  await openClass(FRANCAIS, GREEN);
  assert.ok((await untilPhase("lesson", 72 * 3)) > 0);
  const french = await state();
  assert.deepEqual([french.school.subject, french.school.rule, french.school.title, french.school.pots], ["francais", "le-la", "Le ou la ?", "Vert : le · Rose : la"]);
  assert.equal(french.round.banner, "La classe de la nuit · français · 5 à 7 ans\nLe ou la ?");
  out.french = french.school.ahead;
  assert.equal((await playLesson("le-la", { kind: "picture" })).played.length, 12);
  assert.deepEqual([(await state()).school.phase, (await state()).school.ended.first, (await state()).school.ended.stars], ["summary", 12, 0]);
  const skyKept = await kept(STARS_KEY);
  const notebooks = await books();
  assert.deepEqual(notebooks, [notebook(0), notebook(0, [1, 0], 1), notebook(0, [2, 0], 2), notebook(0, [1, 0], 1)], "a notebook a subject: maths was never opened");
  const TOLD = [
    INTRO,
    "3 règles jouées · 10 étoiles allumées dans le ciel",
    "Sciences",
    ["vivant", "Vivant ou non vivant ?", "« 🐱 chat » : vivant · « ⚽ ballon » : non vivant", "1 leçon terminée · 12 pancartes rangées · 0 étoile allumée sur 12"],
    "Anglais",
    ["image-mot", "Le mot va avec l'image ?", "« 🐱 cat » : oui · « 🐶 cat » : non", "2 leçons terminées · 24 pancartes rangées · 10 étoiles allumées sur 12", `À revoir ensemble : « ${MISSED} »`],
    "Français",
    ["le-la", "Le ou la ?", "« 🐱 chat » : le · « 🐮 vache » : la", "1 leçon terminée · 12 pancartes rangées · 0 étoile allumée sur 12"],
    NOTE,
  ];
  assert.deepEqual((await told()).lines, TOLD, "the rules played, the stars lit, and the one placard that was missed at the first throw twice");

  // ---- the same device again: the sky is found, and the page tells the parent
  const back = await open(PAGE);
  assert.deepEqual([back.school.phase, back.school.sky.lit, back.school.sky.kept, await kept(STARS_KEY)], ["closed", 10, true, skyKept], "a reload finds the stars");
  assert.deepEqual([back.school.sky.drawn.lit, back.school.sky.drawn.faint, back.school.sky.drawn.lines, back.school.sky.drawn.calls], [10, 26, 9, 2], "ten stars on, and the rest of the three constellations that were begun");
  assert.deepEqual(back.school.sky.drawn.figures.filter((one) => one.begun).map((one) => [one.rule, one.lit, one.room]), [["vivant", 0, 12], ["image-mot", 10, 12], ["le-la", 0, 12]]);
  assert.deepEqual(Object.values(back.school.subjects).map((book) => [book.level, book.next]), [[0, "points-5"], [0, "flotte"], [0, "image-mot"], [0, "le-la"]], "and each subject is where it was");
  assert.deepEqual([back.round.banner, back.season.slate], [WELCOME, IDLE_SLATE], "with the welcome of the night");
  out.calls.sky = await calls();
  assert.equal(out.calls.sky - out.calls.welcome, 2, "the sky of what is known is two draw calls, whatever it holds: its stars, and the lines between them");
  const found = await told();
  assert.deepEqual([found.empty, found.open, found.lines], ["false", false, TOLD], "the parent's word is written as the page loads, closed until it is asked for");
  for (const line of found.lines.flatMap((part) => (Array.isArray(part) ? part.slice(3).map((words) => words.split(" : ")[0]) : [part]))) assert.doesNotMatch(line, GENTLE, `no mark and no word against the child: ${line}`);
  const thrown = back.thrown;
  await page.click("#recap summary");
  const opened = await told();
  assert.deepEqual([opened.open, (await state()).thrown], [true, thrown], "a click opens it, and throws no slime");
  const room = await page.evaluate(() => { const box = document.querySelector("#recap").getBoundingClientRect(); return box.bottom <= innerHeight && box.right <= innerWidth && box.left > document.querySelector("#panel").getBoundingClientRect().right; });
  assert.equal(room, true, "open, it fits the page beside the panel");
  await shot("slime-subjects-recap.png", false);
  await page.click("#recap summary");
  await view(...skyward(figure.turn, figure.rise));
  await shot("slime-subjects-sky.png");
  await view(...STANDING);
  await shot("slime-subjects-sky-standing.png");
  await view(...DESK);

  // ---- trial lessons from the address: a placard of a word, and one of two words; no star, nothing kept
  for (const [rule, kind, title, banner] of [
    ["nom-verbe", "word", "Nom ou verbe ?", "La classe de la nuit · français · 8 à 10 ans\nNom ou verbe ?"],
    ["traduction", "pair", "Le mot et sa traduction vont ensemble ?", "La classe de la nuit · anglais · 8 à 10 ans\nLe mot et sa traduction vont ensemble ?"],
  ]) {
    const trial = await open(`${PAGE}?lecon=${rule}`);
    assert.equal(trial.school.next, rule, `?lecon=${rule} asks for that rule, whatever the subject and the level`);
    await throwAtLantern(GREEN);
    assert.ok((await untilPhase("lesson", 72 * 3)) > 0, "a trial lesson starts from the lantern of knowledge");
    const taught = await state();
    assert.deepEqual([taught.school.rule, taught.school.title, taught.round.banner, taught.school.garland.out], [rule, title, banner, 0]);
    const lesson = await playLesson(rule, { kind, trial: true });
    assert.deepEqual([lesson.played.length, new Set(lesson.played).size], [12, 12], "twelve placards, twelve different ones");
    if (kind === "pair") assert.ok(lesson.played.every((card) => /^\S.* = \S/.test(card)), `a word and what the placard says it means: ${lesson.played}`);
    const tried = await state();
    assert.deepEqual([tried.school.phase, tried.school.ended.stars, tried.school.sky.lit], ["summary", 0, 10]);
    assert.deepEqual([await kept(STARS_KEY), await books(), (await told()).lines], [skyKept, notebooks, TOLD], "a trial lesson lights no star, writes in no notebook and tells the parent nothing");
  }
  out.pictured = [...pictured].sort();
  assert.deepEqual(out.pictured, ["pair-near", "pair-side", "picture-near", "picture-side", "word-near", "word-side"], "a picture, a word and a pair of words were each pictured on a near marmot and on one at the side");
  assert.equal((await open(`${PAGE}?lecon=rien`)).school.next, "points-5", "a rule that does not exist is not asked for");

  // ---- trial skies and the trial board of the pictures: for a person in the headset to look at, never kept
  const part = await open(`${PAGE}?ciel=essai`);
  assert.deepEqual([part.school.sky.kept, part.school.sky.room, await kept(STARS_KEY)], [false, 210, skyKept], "a trial sky is not the device's, and leaves it alone");
  assert.deepEqual([part.school.sky.lit, part.school.sky.drawn.lit], [104, 104], "the same trial sky every time");
  const stages = part.school.sky.drawn.figures;
  assert.ok(stages.some((one) => !one.begun) && stages.some((one) => one.begun && one.lit === 0) && stages.some((one) => one.lit > 0 && one.lit < one.room) && stages.some((one) => one.lit === one.room), "never played, begun, under way and whole");
  assert.equal((await told()).lines.filter((line) => Array.isArray(line)).length, stages.filter((one) => one.begun).length, "the parent's word shows the trial too");
  const under = stages.find((one) => one.lit > 2 && one.lit < one.room);
  await view(...skyward(under.turn, under.rise));
  await shot("slime-subjects-sky-trial.png");
  await view([0, 1.6, 0], [0, 80, -100]);
  await shot("slime-subjects-sky-trial-up.png");
  const whole = await open(`${PAGE}?ciel=plein`);
  assert.deepEqual([whole.school.sky.lit, whole.school.sky.drawn.lit, whole.school.sky.drawn.faint, whole.school.sky.drawn.lines, whole.school.sky.drawn.calls], [210, 210, 0, 192, 2], "every star on: eighteen constellations, each a tree of lines");
  assert.equal((await calls()) - out.calls.welcome, 2, "a whole sky costs what ten stars cost");
  assert.equal(await kept(STARS_KEY), skyKept);
  await view([0, 1.6, 0], [0, 80, -100]);
  await shot("slime-subjects-sky-whole.png");
  const trialBoard = await open(`${PAGE}?planche=images`);
  assert.deepEqual(trialBoard.school.pictures, { shown: 96, rows: 8 }, "every picture of the lists on one board");
  assert.equal((await calls()) - out.calls.sky, 1, "one draw call more");
  // Whether this browser paints them in colour, for the record only: the Quest's own answer is what matters.
  out.pictures = await page.evaluate(() => {
    const canvas = window.__SLIME_LAB__.school.pictures.mesh.material.map.image;
    const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
    let vivid = 0;
    for (let index = 0; index < data.length; index += 16) if (Math.max(data[index], data[index + 1], data[index + 2]) - Math.min(data[index], data[index + 1], data[index + 2]) > 90) vivid++;
    return { width: canvas.width, height: canvas.height, vivid: vivid / (data.length / 16) };
  });
  await view(...STANDING);
  await shot("slime-subjects-pictures.png");
  await view([0, 1.6, 0], [0, 1.6, -2.4]);
  await shot("slime-subjects-pictures-level.png");
  await view(...DESK);

  // ---- a night on the same device: the stars stay, and pale with the dawn like the others
  await open(PAGE);
  await page.keyboard.press("Enter");
  await steps(72);
  const night = await state();
  assert.deepEqual([night.night.phase, night.school.phase, night.school.sky.drawn.lit, night.school.sky.drawn.light], ["round", "closed", 10, 1], "the night is played under the same sky");
  const dawned = await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    const told = () => JSON.parse(window.render_game_to_text());
    // The first marmot of a first night waits to be shown how: one blob for it.
    let shown = false;
    for (let frame = 0; frame < 72 * 20 && !shown; frame++) {
      const { round } = told();
      if (round.waiting && round.out.length > 0) {
        lab.throwAt(...lab.marmotAt(round.out[0].burrow));
        shown = true;
      }
      lab.step(1 / 72);
    }
    if (!shown) return -2;
    // Then nobody throws: half a second at a time, for four minutes at most, the night ends by itself.
    for (let turn = 0; turn < 480; turn++) {
      if (told().night.phase === "dawn") return turn;
      for (let frame = 0; frame < 36; frame++) lab.step(1 / 72);
    }
    return -1;
  });
  assert.ok(dawned > 0, `a night left alone after its first marmot ends at dawn: ${dawned}`);
  await steps(72 * 8);
  const dawn = await state();
  assert.deepEqual([dawn.night.phase, dawn.school.sky.lit, dawn.school.sky.drawn.lit], ["dawn", 10, 10]);
  assert.ok(dawn.school.sky.drawn.light < 0.2 && dawn.school.sky.drawn.light > 0.05, `the stars of what is known pale with the dawn, and are not put out: ${dawn.school.sky.drawn.light}`);
  assert.deepEqual([await kept(STARS_KEY), await books()], [skyKept, notebooks], "a night changes nothing of what the class keeps");
  await view(...skyward(figure.turn, figure.rise));
  await shot("slime-subjects-dawn.png");
  await view(...DESK);

  // ---- ?partie=neuve puts the sky and the four notebooks away with the rest; the gong sends the lanterns back
  const fresh = await open(`${PAGE}?partie=neuve`);
  assert.deepEqual([fresh.school.sky.lit, fresh.school.sky.drawn.calls, await kept(STARS_KEY), await books()], [0, 0, null, [null, null, null, null]], "a game from nothing: no star, no level");
  assert.equal((await told()).empty, "true");
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.strikeLantern()), true);
  assert.ok((await untilHung()) > 0);
  await page.keyboard.press("Enter");
  await steps(72 * 2);
  const gone = await state();
  assert.deepEqual([gone.night.phase, gone.school.phase, gone.school.garland.out, gone.school.lantern.standing], ["round", "closed", 0, false], "the gong while the lanterns hang starts the night: they go down with the lantern of knowledge");
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.chooseSubject(0)), false, "and answer nothing during a night");

  // ---- the lab, on the same device, has neither lanterns nor a word for the parent
  const lab = await open("slime-lab.html");
  assert.equal(lab.school, undefined);
  assert.deepEqual(await page.evaluate(() => [document.querySelector("#recap"), window.__SLIME_LAB__.chooseSubject(0)]), [null, false]);

  out.contextLosses = (await drawing()).losses;
  out.stars = known;
  assert.deepEqual(outside, [], `no outside requests: ${outside.join(", ")}`);
  assert.deepEqual(sent, [], `nothing is sent anywhere: ${sent.join(", ")}`);
  assert.deepEqual(errors, [], `no console errors: ${errors.join(" | ")}`);
  writeFileSync(path.join(ART, "slime-subjects.json"), JSON.stringify(out, null, 2));
  console.log("slime subjects smoke OK", JSON.stringify({ stars: `${plural(known, "étoile", "étoiles")} sur 12 en anglais`, dawn: dawn.school.sky.drawn.light, pictured: out.pictured.length, pictures: `${trialBoard.school.pictures.shown} images, ${(out.pictures.vivid * 100).toFixed(1)} % de points colorés`, calls: out.calls }));
} finally {
  await browser.close();
}
