import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SMOKE_TIMEOUT, applySmokeTimeout, launchSmokeBrowser } from "./smoke-harness.mjs";

// "Slime et Marmottes", the game's page, as a desktop browser meets it: the welcome without a
// menu, the gong that starts the next night, the seven moon stones, the first night's marmot that
// waits, and what the device keeps. The lab's own journey (gestures, slime, the night's rules, the
// hill) is scripts/smoke-slime-lab.mjs: this one only plays what the game's page adds, with the
// mouse stand-in and frames stepped by hand. Headless Chromium has no immersive VR: nothing here
// says whether the title and the stones can be read in a headset, whether a stone can be hit with
// a bare hand, or whether a child understands the marmot that waits.

const BASE = (process.env.SMOKE_BASE || "http://127.0.0.1:4173/").replace(/\/?$/, "/");
const ART = process.env.SMOKE_ARTIFACTS || path.resolve("output/smoke");
mkdirSync(ART, { recursive: true });
const origin = new URL(BASE).origin;
const PAGE = "slime-et-marmottes.html";
/** Where the game keeps its season, its hill and its record on the device; and where the lab keeps its own. */
const SEASON_KEY = "graphysx.slime-et-marmottes.season";
const HILL_KEY = "graphysx.slime-et-marmottes.hill";
const RECORD_KEY = "graphysx.slime-et-marmottes.night.45";
const LAB_HILL_KEY = "graphysx.slime-lab.hill";
const LAB_RECORD_KEY = "graphysx.slime-lab.night.45";

const errors = [];
const outside = [];
const browser = await launchSmokeBrowser();
const out = {};
try {
  // One page for the whole journey: what the device keeps is the point, and a new page of this
  // browser would be another device.
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  applySmokeTimeout(page);
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!["data:", "blob:"].includes(url.protocol) && url.origin !== origin) outside.push(request.url());
  });
  // Chance is seeded from the first line of the page: the same slime lands the same way every run.
  // And a headless browser can lose its WebGL context just after load (see smoke-slime-lab.mjs):
  // losses are counted, so that a capture is never taken over one.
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
  /**
   * A picture of the page as it is. `bare` leaves the page's notice out of it: a player in the
   * headset has none, and on a desktop it stands over the left of the slab's foot.
   */
  const shot = async (name, bare = false) => {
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
        return;
      }
      assert.ok(attempt < 3, `${name}: the WebGL context kept being lost`);
    }
  };
  /** Open a page of this site on this device, frames stepped by hand from then on. */
  const open = async (address) => {
    await page.goto(`${BASE}${address}`, { waitUntil: "domcontentloaded", timeout: SMOKE_TIMEOUT });
    await page.waitForFunction(() => !!window.__SLIME_LAB__ && JSON.parse(window.render_game_to_text()).time > 0.3, null, { timeout: SMOKE_TIMEOUT });
    await page.evaluate(() => window.__SLIME_LAB__.manual(true));
    return state();
  };
  const steps = (frames) => page.evaluate((count) => { for (let frame = 0; frame < count; frame++) window.__SLIME_LAB__.step(1 / 72); }, frames);
  /**
   * Step until a value of the state, found by its dotted path, is `is`, is above `above`, or is a
   * list that `has` a marmot in that phase. Returns the frames it took, or -1 after `most` frames.
   */
  const stepUntil = (where, test, most) => page.evaluate(([keys, { is, above, has }, limit]) => {
    const lab = window.__SLIME_LAB__;
    for (let frame = 0; frame <= limit; frame++) {
      const value = keys.reduce((node, key) => node[key], JSON.parse(window.render_game_to_text()));
      if (has !== undefined ? value.some((marmot) => marmot.phase === has) : is !== undefined ? value === is : value > above) return frame;
      lab.step(1 / 72);
    }
    return -1;
  }, [where.split("."), test, most]);
  /**
   * Play the round on from here to its end. With `aim`, a blob is thrown at every marmot as it
   * comes out, as the mouse would. Returns the blobs thrown and whether a marmot ever waited.
   */
  const playRound = (aim) => page.evaluate((throwing) => {
    const lab = window.__SLIME_LAB__;
    const seen = { thrown: 0, waited: false };
    const aimed = new Set();
    while (lab.round.phase === "playing") {
      seen.waited ||= lab.round.waiting;
      lab.round.marmots.forEach((marmot, burrow) => {
        if (marmot.phase === "hidden") {
          aimed.delete(burrow);
          return;
        }
        if (!throwing || marmot.phase !== "rising" || aimed.has(burrow)) return;
        aimed.add(burrow);
        lab.throwAt(...lab.marmotAt(burrow));
        seen.thrown++;
      });
      lab.step(1 / 72);
    }
    return seen;
  }, aim);
  /** A blob from a pot to the middle of a moon stone, or to the gong. */
  const throwAtStone = (stone) => page.evaluate((index) => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.clearing.faces[index].centre.toArray()); }, stone);
  const throwAtGong = () => page.evaluate(() => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.world.gong.centre.toArray()); });
  const plural = (count, word) => `${count} ${word}${count > 1 ? "s" : ""}`;
  const moonsOf = (hits, came) => (came ? [0.4, 0.6, 0.8].filter((share) => hits / came >= share).length : 0);
  const NEVER = [-1, -1, -1, -1, -1, -1, -1];
  const HEAD = "Slime et Marmottes\nLa Veillée\n";
  /** The desktop camera, a standing player's eyes on the slab, and a close look at the foot of the slab. */
  const DESK = [[0, 1.66, 0.75], [0, 1.05, -3.2]];
  const STANDING = [[0, 1.6, 0], [0, 1.2, -3.3]];
  const STONES = [[0, 1.2, -1.45], [0, 0.62, -3.2]];
  /** Decals held to a disc, as shaders.ts numbers them: slime on a moon stone is one. */
  const ON_DISC = 3;

  // ---- arriving: nothing is asked
  await page.goto(`${BASE}${PAGE}`, { waitUntil: "domcontentloaded", timeout: SMOKE_TIMEOUT });
  await page.waitForFunction(() => !!window.__SLIME_LAB__ && JSON.parse(window.render_game_to_text()).time > 0.3, null, { timeout: SMOKE_TIMEOUT });
  // The browser answers the VR question in its own time: wait for the answer itself before reading it.
  await page.waitForFunction(() => !/^Vérification/.test(document.querySelector("#status").textContent), null, { timeout: SMOKE_TIMEOUT });
  out.chrome = await page.evaluate(() => ({
    tab: document.title,
    language: document.documentElement.lang,
    title: document.querySelector("#panel h1").textContent,
    season: document.querySelector("#panel .season").textContent,
    status: document.querySelector("#status").textContent,
    enterHidden: document.querySelector("#enter").hidden,
    settings: document.querySelectorAll("#panel a, #panel nav, #panel input, #panel select").length,
    words: document.querySelector("#panel").textContent.replace(/\s+/g, " "),
    fits: document.querySelector("#panel").scrollHeight <= document.querySelector("#panel").clientHeight,
  }));
  assert.deepEqual([out.chrome.tab, out.chrome.language, out.chrome.title, out.chrome.season], ["Slime et Marmottes · GraphysX", "fr-CA", "Slime et Marmottes", "La Veillée"]);
  assert.match(out.chrome.status, /Pas de VR ici/);
  assert.equal(out.chrome.enterHidden, true, "no Enter button where VR cannot start");
  assert.equal(out.chrome.settings, 0, "the page offers no setting: they stay in the address");
  assert.match(out.chrome.words, /gong doré.*sept pierres de lune/, "it says how a night starts and what the stones are");
  assert.equal(out.chrome.fits, true, "a short page: the whole panel shows at 720 px without scrolling");

  const idle = await state();
  assert.equal(idle.mode, "desktop");
  assert.equal(idle.splats + idle.flying + idle.thrown, 0, "nothing thrown before the player does anything");
  assert.deepEqual([idle.night.phase, idle.round.phase, idle.round.fieldClear, idle.round.out.length, idle.round.waiting], ["idle", "idle", false, 0, false], "no night, no round and no marmot until the gong is struck");
  assert.equal(idle.round.banner, "Slime et Marmottes\nLance sur le gong pour veiller", "the banner says the game's name and sends to the gong");
  assert.equal(idle.season.slate, `${HEAD}Lance de la slime sur le gong doré\nLa première des 7 nuits commence`, "the slab carries the title, the season and what to do");
  assert.equal(idle.season.slateShown, 1);
  assert.deepEqual([idle.season.title, idle.season.name], ["Slime et Marmottes", "La Veillée"]);
  assert.deepEqual([idle.season.nights, idle.season.played, idle.season.moons, idle.season.room, idle.season.complete], [NEVER, 0, 0, 21, false], "a device that has never played: seven nights, none played");
  assert.deepEqual([idle.season.next, idle.season.night], [0, -1], "the gong leads to the first night");
  assert.deepEqual(idle.season.answers, [true, false, false, false, false, false, false], "only the first stone is awake");
  assert.equal(idle.season.stones.signs, "0:next0,asleep0,asleep0,asleep0,asleep0,asleep0,asleep0");
  assert.deepEqual([idle.season.stones.standing, idle.season.stones.tucked], [true, 0]);
  assert.deepEqual([idle.hill.lit, idle.hill.kept], [0, true], "and a dark hill of its own");
  for (const key of [SEASON_KEY, HILL_KEY, RECORD_KEY, LAB_HILL_KEY, LAB_RECORD_KEY]) assert.equal(await kept(key), null, `nothing is kept yet: ${key}`);
  // Seven stones in a row at the foot of the slab, left to right, each in view of a standing player and of the desktop camera.
  const centres = idle.season.stones.centres;
  assert.equal(centres.length, 7);
  centres.forEach(([x, y, z], stone) => {
    assert.ok(Math.abs(x - (stone - 3) * 0.42) < 0.03 && z < -3.05 && z > -3.3 && y > 0.4 && y < 0.75, `stone ${stone + 1} stands at the foot of the slab: ${[x, y, z]}`);
  });
  out.stonesSeen = await page.evaluate(([views, places]) => {
    const { camera } = window.__SLIME_LAB__;
    const Vector3 = camera.position.constructor;
    const back = [camera.position.toArray(), camera.quaternion.toArray()];
    const seen = views.map(([eye, to]) => {
      camera.position.set(...eye);
      camera.lookAt(...to);
      camera.updateMatrixWorld(true);
      return places.map((place) => { const at = new Vector3(...place).project(camera); return Math.abs(at.x) < 0.95 && Math.abs(at.y) < 0.95 && at.z < 1; });
    });
    camera.position.set(...back[0]);
    camera.quaternion.set(...back[1]);
    camera.updateMatrixWorld(true);
    return seen;
  }, [[DESK, STANDING], centres]);
  assert.ok(out.stonesSeen.flat().every(Boolean), `every stone is in view: ${JSON.stringify(out.stonesSeen)}`);
  // The bench's board of measures is the lab's instrument: the game shows none of it.
  const board = () => page.evaluate(() => window.__SLIME_LAB__.world.station.children.filter((child) => child.isMesh && child.geometry.type === "PlaneGeometry").map((child) => child.visible));
  assert.deepEqual(await board(), [false], "no board of measures beside the pots");
  await shot("slime-game-welcome.png");
  await view(...STANDING);
  await shot("slime-game-welcome-standing.png", true);
  await view(...DESK);

  // ---- already playing with slime: a click throws, the slab is painted over its words
  await page.mouse.click(640, 250);
  assert.equal((await state()).flying, 1, "a click throws one blob");
  await page.evaluate(() => window.advanceTime(2500));
  const painted = await state();
  assert.deepEqual([painted.flying, painted.splats, painted.night.phase], [0, 1, "idle"], "it landed on the slab, and no night began");
  assert.equal(painted.season.slate, idle.season.slate, "the words stay under the slime");
  // Slime on a stone that is asleep sticks to it, and starts nothing.
  await page.evaluate(() => window.__SLIME_LAB__.manual(true));
  await throwAtStone(3);
  await steps(72 * 2);
  const asleep = await state();
  assert.deepEqual([asleep.splats, asleep.night.phase, asleep.round.phase, asleep.season.night], [2, "idle", "idle", -1], "the fourth stone is asleep: slime on it starts no night");
  out.onStone = await page.evaluate(() => window.__SLIME_LAB__.piece("splats", 1).kind);
  assert.equal(out.onStone, ON_DISC, "and it is the stone that holds that slime");
  await view(...STONES);
  await shot("slime-game-stones.png", true);
  await view(...DESK);

  // ---- the gong starts the first night, and its first marmot waits
  await page.evaluate(() => window.__SLIME_LAB__.seedRounds(7));
  await throwAtGong();
  out.gong = await stepUntil("round.phase", { is: "countdown" }, 150);
  assert.ok(out.gong > 0, "a blob on the gong starts the countdown");
  const struck = await state();
  assert.deepEqual([struck.night.phase, struck.night.stage, struck.round.open, struck.season.night], ["round", 0, [0, 1, 2], 0], "the first night of the season, at the foot of the hill");
  assert.equal(struck.round.banner, "Nuit 1 · manche 1 sur 3 · le pied\n3");
  await steps(80);
  const cleared = await state();
  assert.deepEqual([cleared.round.fieldClear, cleared.season.stones.standing, cleared.season.stones.tucked, cleared.season.slateShown], [true, false, 1, 0], "the discs, the gong and the stones go down into the hill, and the writing fades");
  assert.deepEqual(cleared.season.answers, [false, false, false, false, false, false, false], "no stone answers during a night");
  assert.ok(await stepUntil("round.phase", { is: "playing" }, 160) > 0);
  assert.ok(await stepUntil("round.out", { has: "out" }, 72 * 4) > 0, "the first marmot comes out");
  const waiting = await state();
  const patient = waiting.round.out[0];
  assert.deepEqual([waiting.round.out.length, patient.golden, patient.hittable, waiting.round.waiting], [1, false, true, true], "one marmot, out of a near burrow, and it waits");
  assert.ok(patient.burrow <= 2, `a near burrow: ${patient.burrow}`);
  assert.equal(waiting.round.banner, "Nuit 1 · manche 1 sur 3 · le pied\nLance de la slime sur la marmotte", "the banner says what to do, for who can read");
  assert.ok(waiting.round.left > 44 && waiting.round.left < 45, `the round has hardly begun: ${waiting.round.left}`);
  // Half a minute without a throw: it is still there, and the round has not lost a second.
  await steps(72 * 30);
  // A blob where a stone stood flies on: the stones are down, nothing there catches it. The stone at
  // the end of the row away from the marmot, so that the blob does not pass over it.
  await throwAtStone(patient.burrow === 0 ? 6 : 0);
  await steps(72 * 3);
  const still = await state();
  assert.deepEqual([still.round.left, still.round.escaped, still.round.hits, still.round.waiting], [waiting.round.left, 0, 0, true], "thirty-three seconds later the clock has not moved and nobody left");
  assert.deepEqual(still.round.out, waiting.round.out, "the same marmot, still out, alone");
  assert.ok(still.hill.moon < 0.02, `the moon waits with it: ${still.hill.moon}`);
  // Four splats by now: the slab, the sleeping stone, the gong, and this one.
  assert.deepEqual([still.night.phase, still.season.night, still.splats], ["round", 0, 4], "the blob at the stone's place landed elsewhere, and the night is the same");
  assert.notEqual(await page.evaluate(() => window.__SLIME_LAB__.piece("splats", 3).kind), ON_DISC, "on the slab or the hill, not on a stone");
  out.patient = { burrow: patient.burrow, left: waiting.round.left };
  const burrow = await page.evaluate((index) => window.__SLIME_LAB__.marmotAt(index), patient.burrow);
  await view([burrow[0] * 0.4, burrow[1] + 1.1, burrow[2] + 2.6], [burrow[0], burrow[1] + 0.25, burrow[2]]);
  await shot("slime-game-tutorial.png", true);
  await view(...STANDING);
  await shot("slime-game-tutorial-standing.png", true);
  await view(...DESK);

  // Hit: the round goes on like any other, and the hill lights up under the game's own key.
  await page.evaluate((index) => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.marmotAt(index)); }, patient.burrow);
  assert.ok(await stepUntil("round.score", { above: 0 }, 200) > 0, "the blob meets the marmot that waited");
  // Settled in the headset (2027-01-02): what stays on its fur is the blob that was thrown, 5 cm in
  // radius, flattened there. It was a gob of 13 cm, there at once: as if a much bigger ball had landed.
  const gobOf = () => page.evaluate((index) => window.__SLIME_LAB__.gobOf(index), patient.burrow);
  const landed = await gobOf();
  assert.ok(landed && landed.wide <= 0.05 && landed.thick <= 0.05, `the gob lands no bigger than the blob: ${JSON.stringify(landed)}`);
  await steps(10);
  const spread = await gobOf();
  assert.ok(spread.wide > landed.wide && spread.wide <= 0.08 && spread.thick < landed.thick * 0.7, `and flattens into a patch: ${JSON.stringify(spread)}`);
  const begun = await state();
  assert.deepEqual([begun.round.hits, begun.round.score, begun.round.waiting], [1, 10, false]);
  assert.ok(begun.round.left < waiting.round.left, "the round's time runs again");
  assert.match(begun.round.banner, /^Nuit 1 · manche 1 sur 3 · le pied\n0:4\d {3}· {3}10 lueurs$/, `the clock is back: ${begun.round.banner}`);
  assert.equal(begun.hill.lit, 1, "its mushroom is lit");
  assert.deepEqual([JSON.parse(await kept(HILL_KEY)).lit, await kept(LAB_HILL_KEY)], [begun.hill.lights, null], "the game keeps its own hill, and the lab's is not touched");
  const foot = await playRound(true);
  assert.equal(foot.waited, false, "only the first marmot waits");
  const rested = await state();
  assert.deepEqual([rested.night.phase, rested.night.stage, rested.round.fieldClear], ["pause", 0, true], "the round is over and the night waits");
  assert.ok(rested.round.hits > 4, `blobs at rising marmots score: ${rested.round.hits}`);
  assert.equal(await kept(SEASON_KEY), null, "a round is not a night: the season is not written yet");

  // The pause: the discs and the gong come back, the stones stay down, the slab says what comes next.
  await steps(72 * 2);
  const paused = await state();
  assert.deepEqual([paused.round.fieldClear, paused.season.stones.standing, paused.season.slateShown], [false, false, 1], "the gong is back, the stones are not: a night is not left for another");
  assert.equal(paused.season.slate, `${HEAD}Nuit 1 sur 7 · manche 2 sur 3 : le flanc\nLance sur le gong pour continuer`);
  await shot("slime-game-pause.png", true);
  for (const name of ["le flanc", "la crête"]) {
    await page.keyboard.press("Enter");
    await steps(1);
    const next = await state();
    assert.equal(next.round.banner, `Nuit 1 · manche ${next.night.stage + 1} sur 3 · ${name}\n3`);
    assert.ok(await stepUntil("round.phase", { is: "playing" }, 72 * 4) > 0);
    assert.equal((await playRound(true)).waited, false, `nobody waits in the round of ${name}`);
  }

  // ---- the dawn: the night marks its stone with its moons, and the device keeps them
  await steps(72);
  const dawn = await state();
  const total = { glows: dawn.night.glows, hits: dawn.night.hits, came: dawn.night.out, moons: dawn.night.moons };
  assert.deepEqual([dawn.night.phase, dawn.night.short], ["dawn", false]);
  assert.equal(total.moons, moonsOf(total.hits, total.came));
  assert.ok(total.moons >= 1, `a night played by arithmetic earns a moon: ${total.hits} of ${total.came}`);
  const after = [total.moons, -1, -1, -1, -1, -1, -1];
  assert.deepEqual([dawn.season.nights, dawn.season.played, dawn.season.moons, dawn.season.next, dawn.season.night], [after, 1, total.moons, 1, 0], "the first night is played, the gong leads to the second");
  assert.equal(dawn.season.stones.signs, `1:played${total.moons},next0,asleep0,asleep0,asleep0,asleep0,asleep0`, "its stone shows its moons, and the next stone wakes");
  const written = `{"v":1,"nights":"${total.moons}------"}`;
  assert.deepEqual([dawn.season.kept, await kept(SEASON_KEY)], [written, written], "the season is written to the device at dawn");
  assert.equal(await kept(RECORD_KEY), String(total.glows), "and the night's glows as its record, under the game's key");
  assert.equal(dawn.round.banner, `L’aube ! ${plural(total.glows, "lueur")}\n${plural(total.moons, "lune")} sur 3 · ${plural(total.hits, "marmotte")} sur ${total.came}\nNouveau record ! Le gong ouvre la nuit 2`);
  assert.equal(dawn.season.slate, `${HEAD}[${plural(total.moons, "lune")} sur 3]\nNuit 1 : ${plural(total.moons, "lune")} sur 3\n${plural(total.glows, "lueur")} · ${plural(total.hits, "marmotte")} sur ${total.came}\nUn pot de plus s’allume : la slime bleue !\nLe gong ouvre la nuit 2 : les jumelles`, "the slab gives the night's result, the third pot it earned and the night that comes");
  await steps(72 * 2);
  const risen = await state();
  assert.deepEqual([risen.season.stones.standing, risen.season.stones.tucked, risen.season.answers], [true, 0, [true, true, false, false, false, false, false]], "the stones are back: the first can be played again, the second started");
  out.night = { ...total, hill: dawn.hill.lit };
  await shot("slime-game-dawn.png");
  await view(...STANDING);
  await shot("slime-game-dawn-standing.png", true);
  await view(...STONES);
  await shot("slime-game-stones-moons.png", true);

  // ---- the same device again: a reload finds the season, the hill and the record
  const found = await open(PAGE);
  assert.deepEqual([found.season.nights, found.season.next, found.season.night, found.season.kept], [after, 1, -1, written], "after a reload the season is as the night left it");
  assert.equal(found.season.stones.signs, dawn.season.stones.signs);
  assert.deepEqual([found.hill.lights, found.hill.lit, found.night.record], [dawn.hill.lights, dawn.hill.lit, total.glows], "and so are the hill and the record");
  assert.deepEqual([found.night.phase, found.round.phase], ["idle", "idle"], "no night is under way");
  assert.equal(found.round.banner, "Slime et Marmottes\nLance sur le gong pour veiller");
  assert.equal(found.season.slate, `${HEAD}Lance sur le gong : nuit 2 sur 7\nLes jumelles : elles sortent à deux\n${plural(total.moons, "lune")} sur 21 · une pierre de lune rejoue sa nuit`);
  await view(...STANDING);
  await shot("slime-game-kept.png", true);
  await view(...DESK);

  // ---- slime on a stone plays its night again
  await page.evaluate(() => window.__SLIME_LAB__.seedRounds(7));
  await throwAtStone(0);
  out.stone = await stepUntil("round.phase", { is: "countdown" }, 150);
  assert.ok(out.stone > 0, "a blob on the first stone starts a night");
  const again = await state();
  assert.deepEqual([again.night.phase, again.night.stage, again.season.night, again.season.next], ["round", 0, 0, 1], "the first night, not the one the gong leads to");
  assert.equal(again.round.banner, "Nuit 1 · manche 1 sur 3 · le pied\n3");
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.piece("splats", 0).kind), ON_DISC, "the blob that chose it is on the stone");
  // The first night is the first night every time: its first marmot waits again.
  assert.ok(await stepUntil("round.phase", { is: "playing" }, 72 * 4) > 0);
  assert.ok(await stepUntil("round.waiting", { is: true }, 72 * 4) > 0, "its first marmot waits, as it did the first time");
  await steps(72 * 5);
  const second = (await state()).round.out[0];
  await page.evaluate((index) => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.marmotAt(index)); }, second.burrow);
  assert.ok(await stepUntil("round.hits", { is: 1 }, 200) > 0);
  // Then nothing is thrown: the round ends, and a minute of silence ends the night where it is.
  assert.deepEqual(await playRound(false), { thrown: 0, waited: false });
  await steps(72 * 61.5);
  const lesser = await state();
  assert.deepEqual([lesser.night.phase, lesser.night.short, lesser.night.hits], ["dawn", true, 1], "a short night, one marmot hit");
  assert.ok(lesser.night.moons < total.moons, `a lesser night: ${lesser.night.moons} against ${total.moons}`);
  assert.deepEqual([lesser.season.nights, lesser.season.next, await kept(SEASON_KEY)], [after, 1, written], "the stone keeps its best, and the gong still leads to the second night");
  assert.equal(
    lesser.season.slate,
    `${HEAD}[${plural(lesser.night.moons, "lune")} sur 3]\nNuit 1 : ${plural(lesser.night.moons, "lune")} sur 3 · sa pierre garde ${plural(total.moons, "lune")}\n${plural(lesser.night.glows, "lueur")} · 1 marmotte sur ${lesser.night.out}\nLe gong ouvre la nuit 2 : les jumelles`,
  );
  assert.equal(lesser.round.banner.split("\n")[2], `Record ${plural(total.glows, "lueur")} · le gong ouvre la nuit 2`);

  // The gong then opens the second night, the twins' (scripts/smoke-slime-nights.mjs): nobody waits in it, and a marmot left alone leaves by itself.
  await page.keyboard.press("Enter");
  await steps(1);
  const onward = await state();
  assert.deepEqual([onward.night.phase, onward.season.night, onward.round.banner], ["round", 1, "Nuit 2 · manche 1 sur 3 · le pied\n3"]);
  assert.ok(await stepUntil("round.phase", { is: "playing" }, 72 * 4) > 0);
  assert.ok(await stepUntil("round.escaped", { above: 0 }, 72 * 9) > 0, "an untouched marmot of the second night escapes");
  assert.equal((await state()).round.waiting, false);

  // ---- after the seventh night: a season written as the page writes it
  await keep(SEASON_KEY, '{"v":1,"nights":"2131021"}');
  const whole = await open(PAGE);
  assert.deepEqual([whole.season.nights, whole.season.complete, whole.season.played, whole.season.moons], [[2, 1, 3, 1, 0, 2, 1], true, 7, 10]);
  assert.equal(whole.season.next, 4, "the gong leads to the night with the fewest moons: the fifth");
  assert.deepEqual(whole.season.answers, [true, true, true, true, true, true, true], "every stone plays its night again");
  assert.equal(whole.season.stones.signs, "4:played2,played1,played3,played1,played0,played2,played1");
  assert.equal(whole.season.slate, `${HEAD}Les sept nuits sont veillées : 10 lunes sur 21\nLes timides : elles regardent avant de sortir\nLe gong rejoue la nuit 5 · une pierre de lune rejoue la sienne`);
  assert.equal(whole.round.banner, "Slime et Marmottes\nLance sur le gong pour veiller");
  await view(...STANDING);
  await shot("slime-game-season.png", true);
  await view(...STONES);
  await shot("slime-game-season-stones.png", true);
  await view(...DESK);
  await throwAtStone(6);
  assert.ok(await stepUntil("round.phase", { is: "countdown" }, 150) > 0);
  assert.deepEqual([(await state()).season.night, (await state()).round.banner], [6, "Nuit 7 · manche 1 sur 3 · le pied\n3"], "the seventh stone plays the seventh night");
  const replay = await open(PAGE);
  assert.equal(replay.season.kept, '{"v":1,"nights":"2131021"}', "a night that was only started leaves the season as it was");
  await page.keyboard.press("Enter");
  await steps(1);
  assert.deepEqual([(await state()).season.night, (await state()).round.banner], [4, "Nuit 5 · manche 1 sur 3 · le pied\n3"], "and the gong plays the fifth");

  // ---- whatever the device holds, the page gives a season that can be played
  await keep(SEASON_KEY, '{"v":1,"nights":"2?3"');
  assert.deepEqual((await open(PAGE)).season.nights, NEVER, "a season cut short in the writing is a new season");
  await keep(SEASON_KEY, '{"v":0,"nights":"2131021"}');
  assert.deepEqual((await open(PAGE)).season.nights, NEVER, "so is one written in a form this page does not know");
  await keep(SEASON_KEY, '{"v":1,"nights":"2?3"}');
  const mended = await open(PAGE);
  assert.deepEqual([mended.season.nights, mended.season.next, mended.season.answers], [[2, -1, 3, -1, -1, -1, -1], 1, [true, true, true, false, false, false, false]], "a damaged one keeps the nights that can be read");

  // ---- the address: the hill's settings still work, the board can be asked for, and ?partie=neuve starts again
  const lit = await open(`${PAGE}?colline=pleine&mesures=1`);
  assert.deepEqual([lit.hill.kept, lit.hill.lit, lit.season.nights], [false, 168, [2, -1, 3, -1, -1, -1, -1]], "a trial hill with every light on, under the same season");
  assert.deepEqual(await board(), [true], "?mesures=1 puts the board of measures back");
  await view(...STANDING);
  await shot("slime-game-full-hill.png", true);
  await steps(2);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  out.cost = { game: await page.evaluate(() => window.__SLIME_LAB__.cost()) };
  // The lab's own keys, as its page writes them: starting the game again must leave them alone.
  const labHill = JSON.stringify({ v: 1, lit: ["01", "", "", "", "", "", ""] });
  await keep(LAB_HILL_KEY, labHill);
  await keep(LAB_RECORD_KEY, "999");
  assert.notEqual(await kept(HILL_KEY), null);
  assert.notEqual(await kept(RECORD_KEY), null);
  const fresh = await open(`${PAGE}?partie=neuve&manche=30`);
  assert.deepEqual([fresh.season.nights, fresh.season.next, fresh.hill.lit, fresh.night.record], [NEVER, 0, 0, 0], "a game from nothing: no night, a dark hill, no record");
  assert.deepEqual([await kept(SEASON_KEY), await kept(HILL_KEY), await kept(RECORD_KEY)], [null, null, null], "everything the game kept is put away");
  assert.deepEqual([await kept(LAB_HILL_KEY), await kept(LAB_RECORD_KEY)], [labHill, "999"], "and nothing of the lab's");
  assert.equal(await page.evaluate(() => window.location.search), "?manche=30", "the setting leaves the address: a reload does not do it again");
  assert.equal(fresh.round.banner, "Slime et Marmottes\nLance sur le gong pour veiller");

  // ---- the lab, on the same device, is the bench it was: no clearing, its own hill and record
  await keep(SEASON_KEY, written);
  await keep(HILL_KEY, JSON.stringify({ v: 1, lit: ["", "", "", "", "", "", "111111"] }));
  const lab = await open("slime-lab.html");
  assert.equal(lab.season, undefined, "the lab has no season");
  assert.equal(await page.evaluate(() => window.__SLIME_LAB__.clearing), null);
  assert.equal(lab.round.banner, "Lance de la slime sur le gong doré\nUne nuit : 3 manches de 45 s · record 999 lueurs", "its banner, with its own record");
  assert.deepEqual([lab.hill.lights, lab.hill.lit], [["01", "", "", "", "", "", ""], 2], "its own hill, not the game's");
  assert.deepEqual(await board(), [true], "and its board of measures");
  assert.equal(await page.evaluate(() => document.querySelectorAll("#panel nav a[data-param]").length), 20, "every setting is still offered on its page");
  // Where the game's first stone stands the lab has nothing: a blob thrown there lands on the slab or the hill.
  await page.evaluate((at) => window.__SLIME_LAB__.throwAt(...at), centres[0]);
  await steps(72 * 3);
  const bare = await state();
  assert.deepEqual([bare.splats, bare.night.phase], [1, "idle"]);
  assert.notEqual(await page.evaluate(() => window.__SLIME_LAB__.piece("splats", 0).kind), ON_DISC, "no stone to land on");
  // What the game adds to a frame, both pages under the same fully lit hill, with the board of
  // measures and from the same place. The clearing: the stones, their faces, the light round one of
  // them, the writing. The night class, closed: its lantern's post, its paper and its light
  // (scripts/smoke-slime-lesson.mjs plays the class itself). The third pot, which this season has
  // earned: seven draw calls when it is looked at (scripts/smoke-slime-nights.mjs counts them), of
  // which one is within the bounds of this view, the bench being under it. The mist and the wind
  // are not drawn outside their nights.
  await open("slime-lab.html?colline=pleine");
  await view(...STANDING);
  await steps(2);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  out.cost.lab = await page.evaluate(() => window.__SLIME_LAB__.cost());
  assert.equal(out.cost.game.calls - out.cost.lab.calls, 4 + 3 + 1, `the clearing costs four draw calls, the lantern of the class three and the third pot one from here: ${JSON.stringify(out.cost)}`);

  out.state = dawn;
  out.contextLosses = (await drawing()).losses;
  assert.deepEqual(outside, [], `no outside requests: ${outside.join(", ")}`);
  assert.deepEqual(errors, [], `no console errors: ${errors.join(" | ")}`);
  writeFileSync(path.join(ART, "slime-game.json"), JSON.stringify(out, null, 2));
  console.log("slime game smoke OK", JSON.stringify({ night: `${total.glows} lueurs, ${total.moons} lune(s), ${total.hits}/${total.came}`, patient: `terrier ${out.patient.burrow}, ${out.patient.left.toFixed(2)} s tenues 33 s`, lesser: `${lesser.night.moons} lune(s)`, cost: out.cost }));
} finally {
  await browser.close();
}
