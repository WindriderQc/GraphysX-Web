import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SMOKE_TIMEOUT, applySmokeTimeout, launchSmokeBrowser } from "./smoke-harness.mjs";

// The slime lab as a desktop browser meets it, then with hands placed joint by joint through the
// shared input rig. Headless Chromium has no immersive VR: this proves the page, the mouse
// stand-in and the gesture logic from tracked joints to slime on the wall. It does not prove how
// the gestures feel, how well a Quest tracks a real swing or reads a hand that opens in the
// middle of one, or the headset frame rate.

const BASE = (process.env.SMOKE_BASE || "http://127.0.0.1:4173/").replace(/\/?$/, "/");
const ART = process.env.SMOKE_ARTIFACTS || path.resolve("output/smoke");
mkdirSync(ART, { recursive: true });
const origin = new URL(BASE).origin;

/**
 * Hands for a page of the lab, placed joint by joint. A hand is open, its fingers hanging from the
 * knuckles as when reaching into a pot, or closed into a fist; either can pinch. Slot 0 is the left
 * hand, slot 1 the right one; the right hand starts over its pot.
 *
 * Joints placed by position carry no rotation, and the rig's skinned hand cannot be posed without:
 * three joints the lab never reads (bases of the palm's bones) are left out, so that the rig draws
 * the joints themselves, as it does in the headset for a hand it only half sees. Captures then show
 * where the fingers are.
 */
const installHands = (target) => target.evaluate(() => {
  const lab = window.__SLIME_LAB__;
  lab.manual(true);
  const Group = lab.input.group.constructor;
  const FINGERS = ["index", "middle", "ring", "pinky"];
  // Offsets from the hollow of the hand, for a right hand: +x to its little finger, +y up, +z toward the player.
  const WRIST = [0.005, 0.125, 0.02];
  const PALM = { index: [-0.01, 0.112, 0.02] };
  const KNUCKLE = { index: [-0.02, 0.03, -0.01], middle: [-0.003, 0.032, -0.012], ring: [0.014, 0.031, -0.008], pinky: [0.03, 0.03, 0] };
  // From its knuckle, a finger's two joints and its tip: hanging straight, or folded back into the palm.
  const FINGER = {
    open: [[0.001, -0.04, -0.004], [0.003, -0.062, -0.007], [0.005, -0.075, -0.01]],
    fist: [[0, -0.025, 0.035], [0, -0.003, 0.045], [0, 0.015, 0.033]],
  };
  const THUMB = {
    open: [[-0.015, 0.1, 0.035], [-0.035, 0.07, 0.04], [-0.04, 0.03, 0.04], [-0.03, -0.01, 0.03]],
    fist: [[-0.015, 0.1, 0.035], [-0.033, 0.075, 0.045], [-0.032, 0.048, 0.055], [-0.022, 0.025, 0.055]],
  };
  const offsets = {};
  for (const shape of ["open", "fist"]) {
    const table = { wrist: WRIST };
    ["metacarpal", "phalanx-proximal", "phalanx-distal", "tip"].forEach((part, index) => { table[`thumb-${part}`] = THUMB[shape][index]; });
    for (const finger of FINGERS) {
      const knuckle = KNUCKLE[finger];
      if (PALM[finger]) table[`${finger}-finger-metacarpal`] = PALM[finger];
      table[`${finger}-finger-phalanx-proximal`] = knuckle;
      ["phalanx-intermediate", "phalanx-distal", "tip"].forEach((part, index) => {
        table[`${finger}-finger-${part}`] = FINGER[shape][index].map((value, axis) => knuckle[axis] + value);
      });
    }
    offsets[shape] = table;
  }
  // The middle finger is the longest: its tip is the lowest point of an open hand.
  offsets.open["middle-finger-tip"] = [0, -0.05, -0.02];
  const names = Object.keys(offsets.open);
  const shapes = ["open", "open"];
  /** Close a hand into a fist, or open it: the next pose shows it. */
  window.shape = (index, shape) => { shapes[index] = shape; };
  window.hand = (index, handedness) => {
    const slot = lab.input.slots[index];
    for (const name of names) {
      const joint = new Group();
      joint.visible = true;
      joint.jointRadius = 0.009;
      slot.hand.joints[name] = joint;
      slot.hand.add(joint);
    }
    slot.hand.visible = true;
    slot.ray.visible = false;
    slot.ray.dispatchEvent({ type: "connected", data: { handedness, hand: new Map(), targetRayMode: "tracked-pointer", profiles: [] } });
  };
  window.pose = (index, point, pinch = false) => {
    const slot = lab.input.slots[index];
    // The left hand is the right one seen in a mirror.
    const side = index === 0 ? -1 : 1;
    for (const name of names) {
      const offset = offsets[shapes[index]][name];
      slot.hand.joints[name].position.set(point[0] + side * offset[0], point[1] + offset[1], point[2] + offset[2]);
    }
    if (pinch) for (const name of ["index-finger-tip", "thumb-tip"]) slot.hand.joints[name].position.set(...point);
  };
  // 72 poses per second, like the headset.
  window.move = (index, from, to, seconds, pinch = false) => {
    const frames = Math.round(seconds * 72);
    for (let frame = 1; frame <= frames; frame++) {
      window.pose(index, from.map((value, axis) => value + (to[axis] - value) * (frame / frames)), pinch);
      lab.step(1 / 72);
    }
  };
  /**
   * A move counted in frames, during which the hand opens: `openAt` is the first frame it is
   * posed open. Returns the blobs thrown so far, after each frame.
   */
  window.swing = (index, from, to, frames, openAt) => {
    const thrown = [];
    for (let frame = 1; frame <= frames; frame++) {
      if (frame === openAt) window.shape(index, "open");
      window.pose(index, from.map((value, axis) => value + (to[axis] - value) * (frame / frames)));
      lab.step(1 / 72);
      thrown.push(lab.state().thrown);
    }
    return thrown;
  };
  // Both hands at once, for the slingshot.
  window.moveBoth = (from, to, seconds, pinch = true) => {
    const frames = Math.round(seconds * 72);
    for (let frame = 1; frame <= frames; frame++) {
      for (const index of [0, 1]) window.pose(index, from[index].map((value, axis) => value + (to[index][axis] - value) * (frame / frames)), pinch);
      lab.step(1 / 72);
    }
  };
  // A grip closes the fingertips on a point; it ends once they have parted, as in the headset.
  window.grip = (index, point) => {
    const slot = lab.input.slots[index];
    window.pose(index, point, true);
    lab.step(1 / 72);
    slot.ray.dispatchEvent({ type: "selectstart", data: slot.source });
    lab.step(1 / 72);
  };
  window.open = (index, point) => {
    const slot = lab.input.slots[index];
    slot.ray.dispatchEvent({ type: "selectend", data: slot.source });
    window.shape(index, "open");
    window.pose(index, point);
    lab.step(1 / 72);
  };
  window.hand(1, "right");
  window.pose(1, [0.3, 1.2, -0.42]);
  lab.step(1 / 72);
});

const errors = [];
const outside = [];
const browser = await launchSmokeBrowser();
const out = {};
try {
  /** A page of the lab whose console errors and outside requests are kept for the end. */
  const open = async () => {
    const opened = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    applySmokeTimeout(opened);
    opened.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    opened.on("pageerror", (error) => errors.push(String(error)));
    opened.on("request", (request) => {
      const url = new URL(request.url());
      if (!["data:", "blob:"].includes(url.protocol) && url.origin !== origin) outside.push(request.url());
    });
    return opened;
  };
  const page = await open();
  const state = () => page.evaluate(() => JSON.parse(window.render_game_to_text()));
  const view = (eye, target) => page.evaluate(([from, to]) => {
    const { camera } = window.__SLIME_LAB__;
    camera.position.set(...from);
    camera.lookAt(...to);
    camera.updateMatrixWorld(true);
  }, [eye, target]);
  // Headless Chromium on a software renderer sometimes loses every WebGL context a fraction of a
  // second after load and restores it a second later (measured on this page and on station.html,
  // neither of which asks for it). The lab recovers by itself; a capture taken meanwhile is a
  // blank page, so a capture waits for a live context and is retaken if one was lost under it.
  await page.addInitScript(() => {
    window.__contextLosses = 0;
    addEventListener("webglcontextlost", () => { window.__contextLosses++; }, true);
  });
  const drawing = () => page.evaluate(() => ({ lost: document.querySelector("#lab").getContext("webgl2").isContextLost(), losses: window.__contextLosses }));
  const shot = async (name) => {
    for (let attempt = 0; ; attempt++) {
      await page.waitForFunction(() => !document.querySelector("#lab").getContext("webgl2").isContextLost(), null, { timeout: SMOKE_TIMEOUT });
      const before = await drawing();
      // Two real frames so the capture shows the state just stepped.
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const picture = await page.screenshot({ path: path.join(ART, name) });
      const after = await drawing();
      if (!after.lost && after.losses === before.losses) {
        // An empty page with its panel is a 30 kB PNG; the night scene is several times that.
        assert.ok(picture.length > 120_000, `${name} shows the scene, not an empty page: ${picture.length} bytes`);
        return;
      }
      assert.ok(attempt < 3, `${name}: the WebGL context kept being lost`);
    }
  };

  await page.goto(`${BASE}slime-lab.html`, { waitUntil: "domcontentloaded", timeout: SMOKE_TIMEOUT });
  await page.waitForFunction(() => !!window.__SLIME_LAB__ && JSON.parse(window.render_game_to_text()).time > 0.3, null, { timeout: SMOKE_TIMEOUT });

  // ---- the page, off the headset
  // The browser answers the VR question in its own time, later than the first frames on a busy
  // machine: wait for the answer itself before reading it.
  await page.waitForFunction(() => !/^Vérification/.test(document.querySelector("#status").textContent), null, { timeout: SMOKE_TIMEOUT });
  out.chrome = await page.evaluate(() => ({
    status: document.querySelector("#status").textContent,
    enterHidden: document.querySelector("#enter").hidden,
    assist: [...document.querySelectorAll('nav a[data-param="aide"]')].map((link) => [link.textContent, link.getAttribute("aria-current"), new URL(link.href).searchParams.get("aide")]),
    round: [...document.querySelectorAll('nav a[data-param="manche"]')].map((link) => [link.textContent, link.getAttribute("aria-current"), new URL(link.href).searchParams.get("manche")]),
    release: [...document.querySelectorAll('nav a[data-param="avance"]')].map((link) => [link.textContent, link.getAttribute("aria-current"), new URL(link.href).searchParams.get("avance")]),
    flow: [...document.querySelectorAll('nav a[data-param="coule"]')].map((link) => [link.textContent, link.getAttribute("aria-current"), new URL(link.href).searchParams.get("coule")]),
    grip: [...document.querySelectorAll('nav a[data-param="prise"]')].map((link) => [link.textContent, link.getAttribute("aria-current"), new URL(link.href).searchParams.get("prise")]),
    hill: [...document.querySelectorAll('nav a[data-param="colline"]')].map((link) => [link.textContent, link.getAttribute("aria-current"), new URL(link.href).searchParams.get("colline")]),
  }));
  assert.match(out.chrome.status, /Pas de VR ici/);
  assert.equal(out.chrome.enterHidden, true, "no Enter button where VR cannot start");
  assert.deepEqual(out.chrome.assist, [["aucune", "false", "0"], ["légère", "true", "0.5"], ["forte", "false", "1"]]);
  assert.deepEqual(out.chrome.round, [["30 s", "false", "30"], ["45 s", "true", "45"], ["60 s", "false", "60"]]);
  assert.deepEqual(out.chrome.release, [["tard", "false", "0"], ["tôt", "true", "35"], ["très tôt", "false", "70"]]);
  assert.deepEqual(out.chrome.flow, [["aucune", "false", "0"], ["légère", "true", "1"], ["marquée", "false", "2"]]);
  assert.deepEqual(out.chrome.grip, [["main fermée", "true", "main"], ["fouetté", "false", "fouet"]], "the blob follows the grip unless the address says otherwise");
  assert.deepEqual(out.chrome.hill, [["gardée", "true", "garde"], ["essai", "false", "essai"], ["pleine", "false", "pleine"]], "the hill is the device's own unless the address says otherwise");
  const idle = await state();
  assert.equal(idle.mode, "desktop");
  assert.equal(idle.hold, "main");
  assert.equal(idle.splats + idle.flying + idle.thrown, 0, "nothing thrown before the player does anything");
  assert.ok(idle.sling.ready && !idle.sling.held);
  assert.deepEqual([idle.night.phase, idle.round.phase, idle.round.fieldClear, idle.round.out.length], ["idle", "idle", false, 0], "no night, no round and no marmot until the gong is struck");
  assert.equal(idle.round.banner, "Lance de la slime sur le gong doré\nUne nuit : 3 manches de 45 s");
  // A device that has never played has a dark hill: 24 lights to light round each of its 7 burrows.
  assert.deepEqual([idle.hill.lit, idle.hill.drawn, idle.hill.room, idle.hill.zones, idle.hill.kept], [0, 0, 168, [0, 0, 0], true]);
  assert.deepEqual([idle.hill.moon, idle.hill.dawn], [0, 0], "a night sky, and the moon waits where it rises");
  assert.ok(idle.hill.toMoon[0] < -0.5 && idle.hill.toMoon[1] > 0.1 && idle.hill.toMoon[2] < -0.5, `on the left ridge, ahead of the player: ${idle.hill.toMoon}`);

  // ---- mouse stand-in: a click throws, slime lands, runs and stays
  await page.mouse.click(640, 250);
  assert.equal((await state()).flying, 1, "a click throws one blob");
  await page.evaluate(() => window.advanceTime(2500));
  const painted = await state();
  assert.equal(painted.flying, 0);
  assert.equal(painted.splats, 1, "it landed");
  assert.ok(painted.specks > 3, `the crown left small drops: ${painted.specks}`);
  // Settled in the headset (2027-01-02): the mark of a drop is a drop wide, where it was up to
  // seventeen centimetres. The blob was 5 cm in radius and its drops 0.75 to 2.25: a mark's body
  // fills 0.42 of its quad's half-width (MARK_SHARE in splash.ts), and is up to 1.45 times as long
  // along the way a skimming drop was going.
  const marks = await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    return Array.from({ length: lab.state().specks }, (_, index) => lab.piece("specks", index).matrix).map((m) => [2 * 0.42 * Math.hypot(m[4], m[5], m[6]), 2 * 0.42 * Math.hypot(m[0], m[1], m[2])]);
  });
  for (const [across, along] of marks) assert.ok(across > 0.015 && across < 0.055 && along >= across - 1e-9 && along < 0.08, `a mark is a drop wide: ${JSON.stringify(marks)}`);
  // One drop in two marks, and chance has no say in it: never more marks than half the crown of the fastest click.
  assert.ok(painted.specks <= 10, `and the ground is not filled with them: ${painted.specks}`);
  assert.ok(painted.drips >= 1, "slime runs down the slab");
  await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    lab.throwAt(0.5, 1.9, -3.4);
    lab.throwAt(-0.7, 1.2, -3.3);
    lab.throwAt(1.1, 0.45, -2.5);
    for (const index of [0, 1, 3]) lab.throwAt(...lab.world.targets[index].centre.toArray());
    window.advanceTime(700);
  });
  // A hit target swings on its foot, then comes back to rest.
  out.swing = await page.evaluate(() => Math.abs(window.__SLIME_LAB__.world.targets[1].pivot.rotation.x));
  assert.ok(out.swing > 0.01, `the hit disc swings: ${out.swing}`);
  await page.evaluate(() => window.advanceTime(6000));
  const scene = await state();
  assert.equal(scene.hits, 3, "three discs were hit");
  assert.equal(scene.splats, 7);
  assert.ok(await page.evaluate(() => Math.abs(window.__SLIME_LAB__.world.targets[1].pivot.rotation.x)) < 0.01, "the disc settles");
  await shot("slime-lab-desktop.png");
  await view([-0.2, 1.5, -1.9], [-0.2, 1.35, -3.4]);
  await shot("slime-lab-splats.png");

  // The slingshot stand-in pulls the pouch, shows the path, lets go, and loads the next colour.
  await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    lab.slingAt(...lab.world.targets[4].centre.toArray());
    window.advanceTime(330);
  });
  const drawn = await state();
  assert.ok(drawn.sling.pull > 0.15 && drawn.sling.path > 8, `pulled, with a dotted path: ${JSON.stringify(drawn.sling)}`);
  await view([0.55, 1.5, 0.15], [0, 1.22, -0.5]);
  await shot("slime-lab-sling.png");
  await page.evaluate(() => window.advanceTime(2500));
  const loosed = await state();
  assert.match(loosed.last, /^lance-pierre · \d/);
  assert.equal(loosed.hits, 4, "the far disc is in range of the slingshot");
  assert.ok(loosed.sling.ready && loosed.sling.color !== drawn.sling.color, "a new colour is loaded");

  // R wipes everything.
  await page.keyboard.press("KeyR");
  const wiped = await state();
  assert.equal(wiped.splats + wiped.specks + wiped.drips + wiped.flying, 0);

  // ---- slime that is down goes on flowing, on the slab and the discs only
  // Light flow is the page's default: about half the splats on the slab let one drop go, some
  // seconds after landing. Chance is seeded for this part, so every run of this smoke sees the
  // same blobs land; the first whose drop will come down clear of the drips of the impact is the
  // one measured. Where the drop is comes from flow.ts (`flowOf`), and the picture is read back
  // there: the shader and the formulas have to agree to about a centimetre.
  await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    lab.manual(true);
    window.__chance = Math.random;
    let a = 7;
    Math.random = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    // Fireflies drift in front of the slab: they are put out while the picture is measured.
    window.__flies = lab.camera.parent.parent.children.filter((child) => child.isPoints);
    for (const flies of window.__flies) flies.visible = false;
  });
  /** What the page draws at each place of the world, [r, g, b], seen face on from a metre in front of `middle`. */
  const drawnAt = async (middle, places, capture = "slime-lab-flow.png") => {
    const at = await page.evaluate(([eye, to, list]) => {
      const { camera } = window.__SLIME_LAB__;
      camera.position.set(...eye);
      camera.lookAt(...to);
      camera.updateMatrixWorld(true);
      const Vector3 = camera.position.constructor;
      return list.map((place) => { const seen = new Vector3(...place).project(camera); return [(seen.x + 1) * 640, (1 - seen.y) * 360]; });
    }, [[middle[0], middle[1] - 0.15, middle[2] + 1], [middle[0], middle[1] - 0.15, middle[2]], places]);
    await shot(capture);
    const picture = (await page.screenshot()).toString("base64");
    return page.evaluate(async ([b64, list]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${b64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      return list.map(([x, y]) => [...context.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 3)]);
    }, [picture, at]);
  };
  let flowing = null;
  for (let attempt = 0; attempt < 12 && !flowing; attempt++) {
    const landed = await page.evaluate(() => {
      const lab = window.__SLIME_LAB__;
      lab.clear();
      lab.throwAt(0.2, 1.75, -3.4);
      for (let frame = 0; frame < 400 && JSON.parse(window.render_game_to_text()).splats < 1; frame++) lab.step(1 / 72);
      // Three seconds: the splat has settled, the crown has landed, and no drop has started.
      for (let frame = 0; frame < 72 * 3; frame++) lab.step(1 / 72);
      const state = JSON.parse(window.render_game_to_text());
      const drips = Array.from({ length: state.drips }, (_, index) => lab.piece("drips", index).matrix).map((m) => ({ x: m[12], width: Math.hypot(m[0], m[1], m[2]) }));
      return { splats: state.splats, drips, piece: lab.piece("splats", 0), now: lab.flowOf(0), later: lab.flowOf(0, 42) };
    });
    assert.equal(landed.splats, 1, "the blob landed on the slab");
    const run = landed.later.runs[0];
    if (!run) continue;
    // Read as bare slab: just under the drop and just beside it. A drip of the impact must not pass there.
    const gap = run.bead + 0.012;
    if (landed.drips.some((drip) => [0, gap, -gap].some((offset) => Math.abs(drip.x - run.tip[0] - offset) < drip.width * 0.3 + 0.004))) continue;
    flowing = { ...landed, run, gap, attempt };
  }
  assert.ok(flowing, "one of twelve seeded blobs sends a drop down clear of its drips");
  {
    const { piece, now, later, run, gap } = flowing;
    assert.equal(piece.kind, 2, "it is held to the slab");
    assert.deepEqual([now.steep, now.runs.length], [1, 0], "three seconds after landing nothing has started to run");
    assert.ok(now.sag > 0 && now.sag < 0.008, `the body has barely begun to slide: ${now.sag} m`);
    const middle = piece.matrix.slice(12, 15);
    const down = (metres) => run.tip.map((value, axis) => value + later.fall[axis] * metres);
    const beside = (metres) => [run.tip[0] + metres, run.tip[1], run.tip[2]];
    // The drop's middle and three places inside it; then just under it and on either side.
    const inside = [run.tip, down(-run.bead * 0.6), beside(run.bead * 0.6), beside(-run.bead * 0.6)];
    const around = [down(gap), beside(gap), beside(-gap)];
    const before = await drawnAt(middle, [...inside, ...around]);
    // Forty-two seconds more, at the headset's 72 frames a second.
    await page.evaluate(() => { for (let frame = 0; frame < 72 * 42; frame++) window.__SLIME_LAB__.step(1 / 72); });
    // The drips of the impact, as the shader draws them now: how long each has grown, a place half
    // a drop under its top and the middle of the drop at its tip.
    const roots = await page.evaluate(() => {
      const lab = window.__SLIME_LAB__;
      const state = JSON.parse(window.render_game_to_text());
      const fract = (value) => value - Math.floor(value);
      return Array.from({ length: state.drips }, (_, index) => {
        const drip = lab.piece("drips", index);
        const m = drip.matrix;
        const width = Math.hypot(m[0], m[1], m[2]);
        const run = Math.hypot(m[4], m[5], m[6]);
        const grown = Math.max(1 - Math.exp(-Math.max(state.time - drip.born - 0.15, 0) * (0.25 + 0.35 * fract(drip.seed * 7.3))), 0.02) * run;
        const down = (metres) => [12, 13, 14].map((at, axis) => m[at] - (m[4 + axis] / run) * metres);
        return { join: drip.clip[0], bead: width * 0.3, grown, top: down(width * 0.15), tip: down(grown - width * 0.3) };
      });
    });
    const ends = roots.flatMap((root) => [root.top, root.tip]);
    const after = await drawnAt(middle, [...inside, ...around, ...ends]);
    const moved = (index) => Math.max(...after[index].map((value, channel) => Math.abs(value - before[index][channel])));
    const arrived = await page.evaluate(() => ({ flow: window.__SLIME_LAB__.flowOf(0), state: JSON.parse(window.render_game_to_text()) }));
    const drop = arrived.flow.runs[0];
    assert.ok(drop && Math.hypot(...drop.tip.map((value, axis) => value - run.tip[axis])) < 1e-6, "the drop is where it was foretold");
    // Light flow under a hand-thrown splat: the drop ends 20 to 35 cm under its middle, 3 to 4 cm wide.
    assert.ok(drop.below > 0.2 && drop.below < 0.35 && drop.bead > 0.014 && drop.bead < 0.022, `a short run: ${drop.below} m, a drop of ${drop.bead} m`);
    assert.ok(drop.below + drop.bead < drop.room - 0.5, "far from the foot of the slab");
    assert.ok(arrived.flow.sag > 0.008 && arrived.flow.sag < 0.026, `the body has slid a centimetre or two: ${arrived.flow.sag} m`);
    for (let index = 0; index < inside.length; index++) assert.ok(moved(index) > 60, `slime is drawn where the drop is (place ${index}): ${before[index]} then ${after[index]}`);
    for (let index = inside.length; index < inside.length + around.length; index++) assert.ok(moved(index) < 25, `and the slab is bare a centimetre past it (place ${index}): ${before[index]} then ${after[index]}`);
    // It is all drawn by the splat itself: no piece was added for it.
    assert.deepEqual([arrived.state.splats, arrived.state.drips], [1, flowing.drips.length], "the flow adds no piece of slime");
    out.flow = { attempt: flowing.attempt, seed: piece.seed, below: drop.below, bead: drop.bead, sag: arrived.flow.sag };
    // A drip is a flat piece of its own, drawn under the splat: it starts well inside the body,
    // which covers it, and comes out from under the body's own edge. The same picture again
    // without the drips: nothing changes where a drip starts, everything where it has come out.
    const showDrips = (on) => page.evaluate((visible) => {
      let root = window.__SLIME_LAB__.camera;
      while (root.parent) root = root.parent;
      root.getObjectByName("drips").visible = visible;
    }, on);
    await showDrips(false);
    const bare = await drawnAt(middle, ends, "slime-lab-flow-bare.png");
    await showDrips(true);
    const added = (index) => Math.max(...bare[index].map((value, channel) => Math.abs(value - after[inside.length + around.length + index][channel])));
    assert.equal(roots.length, 1, "this seeded blob leaves one drip down the slab");
    const emerged = [];
    roots.forEach((root, index) => {
      assert.ok(root.join > root.bead && root.join < 0.3, `drip ${index} starts well inside the body it leaves: the body ends ${root.join} m under its top`);
      assert.ok(added(2 * index) <= 8, `the body covers where drip ${index} starts: ${bare[2 * index]} without the drips, ${after[inside.length + around.length + 2 * index]} with them`);
      // Its drop is clear of the body once the drip is two drops longer than the way out.
      if (root.grown - root.bead > root.join + 2 * root.bead) emerged.push(index);
    });
    assert.deepEqual(emerged, [0], "forty-five seconds on, its drop is well clear of the body");
    for (const index of emerged) assert.ok(added(2 * index + 1) > 60, `and drip ${index} shows below the body: ${bare[2 * index + 1]} without the drips`);
    out.flow.drips = { count: roots.length, emerged: emerged.length, joins: roots.map((root) => root.join), grown: roots.map((root) => root.grown) };
  }
  // On the ground nothing flows, however long it lies there; on a disc it does, and stays on the disc.
  const elsewhere = await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    /** Each splat that is down after a throw and three seconds: what it is on, its flow in 10 s and in 5 min. */
    const thrown = (...at) => {
      lab.clear();
      lab.throwAt(...at);
      for (let frame = 0; frame < 72 * 3; frame++) lab.step(1 / 72);
      const count = JSON.parse(window.render_game_to_text()).splats;
      return Array.from({ length: count }, (_, index) => ({ kind: lab.piece("splats", index).kind, soon: lab.flowOf(index, 10), late: lab.flowOf(index, 300) }));
    };
    const ground = thrown(-1.1, 0.25, -2.1);
    // Seeded blobs at the same disc until one of them sends a drop down: about one in two does.
    let disc = [];
    let attempts = 0;
    do disc = thrown(...lab.world.targets[0].centre.toArray());
    while (++attempts < 12 && !disc.some((piece) => piece.late.runs.length > 0));
    Math.random = window.__chance;
    for (const flies of window.__flies) flies.visible = true;
    lab.clear();
    return { ground, disc, attempts };
  });
  assert.deepEqual(elsewhere.ground.map((piece) => piece.kind), [1], "one splat on the ground");
  const onGround = elsewhere.ground[0];
  assert.deepEqual([onGround.late.steep, onGround.late.sag, onGround.late.runs.length], [0, 0, 0], "nothing flows on the ground");
  assert.deepEqual(elsewhere.disc.map((piece) => piece.kind), [3], "one splat on a disc");
  const onDisc = elsewhere.disc[0];
  assert.ok(onDisc.late.steep === 1 && onDisc.late.sag > onDisc.soon.sag && onDisc.soon.sag > 0, "slime on a disc slides too");
  assert.equal(onDisc.late.runs.length, 1, "one of twelve seeded blobs on the disc sends a drop down");
  for (const drop of onDisc.late.runs) assert.ok(drop.below + drop.bead < drop.room && drop.room < 0.6, `a drop on a disc stops inside its rim: ${JSON.stringify(drop)}`);
  out.flow.disc = { attempts: elsewhere.attempts, below: onDisc.late.runs[0].below, bead: onDisc.late.runs[0].bead, room: onDisc.late.runs[0].room };
  assert.equal((await state()).splats, 0);

  // ---- hands, joint by joint
  await installHands(page);
  const height = (await state()).stationHeight;
  const inPot = [0.3, height + 0.03, -0.42];
  const lifted = [0.32, height + 0.22, -0.36];
  const play = (index, from, to, seconds, pinch = false) => page.evaluate((args) => window.move(...args), [index, from, to, seconds, pinch]);

  // Dip: the hand comes out with a blob of that pot's colour, bigger for a longer dip.
  await play(1, [0.3, 1.2, -0.42], inPot, 0.3);
  const touched = (await state()).hands[1];
  assert.deepEqual([touched.tracked, touched.color, touched.pot], [true, 1, 1], "the right pot gives its colour");
  await play(1, inPot, inPot, 0.6);
  const soaked = (await state()).hands[1];
  assert.ok(soaked.radius > touched.radius + 0.01, "a longer dip takes more slime");
  await play(1, inPot, lifted, 0.35);
  const out1 = (await state()).hands[1];
  assert.deepEqual([out1.pot, out1.thread, out1.color], [-1, true, 1], "a thread of slime still joins the pot and the hand");
  await view([-0.15, 1.5, 0.25], [0.28, 1.08, -0.42]);
  await shot("slime-lab-hand.png");

  // The blob follows the grip. Slime on an open hand is stuck to it: carried briskly, swung back
  // and whipped forward at 4.6 m/s, it stays. The first lab threw it here (see the last section).
  const high = [0.35, 1.35, -0.2];
  const cocked = [0.35, 1.45, 0.15];
  const forward = [0.3, 1.6, -0.75];
  const rest = [0.3, 1.58, -0.8];
  const shape = (index, name) => page.evaluate(([slot, to]) => window.shape(slot, to), [index, name]);
  const swing = (index, from, to, frames, openAt) => page.evaluate((args) => window.swing(...args), [index, from, to, frames, openAt]);
  const frames = (count) => page.evaluate((steps) => { for (let frame = 0; frame < steps; frame++) window.__SLIME_LAB__.step(1 / 72); }, count);
  const speedOf = (last) => Number(/^main · ([\d.]+) m\/s$/.exec(last)?.[1]);
  await play(1, lifted, high, 0.5);
  assert.equal((await state()).hands[1].thread, false, "the thread snapped as the hand moved away");
  await play(1, high, cocked, 0.12);
  await play(1, cocked, forward, 0.2);
  await play(1, forward, rest, 0.15);
  const stuck = await state();
  assert.deepEqual([stuck.thrown, stuck.hands[1].color, stuck.hands[1].closed, stuck.hands[1].armed], [0, 1, false, false], "slime on an open hand waits for the grip: a whip throws nothing");
  await view([0.08, 1.7, -0.4], [0.27, 1.6, -0.8]);
  await shot("slime-lab-stuck.png");

  // The hand closes on it: read as closed on the third frame, and the blob is squeezed to show it.
  await shape(1, "fist");
  out.closing = await page.evaluate((at) => {
    const lab = window.__SLIME_LAB__;
    const seen = [];
    for (let frame = 0; frame < 3; frame++) {
      window.pose(1, at);
      lab.step(1 / 72);
      seen.push(lab.state().hands[1].closed);
    }
    return seen;
  }, rest);
  assert.deepEqual(out.closing, [false, false, true], "a grip takes three frames to count: one bad reading is not a grip");
  await play(1, rest, rest, 0.3);
  const gripped = await state();
  assert.deepEqual([gripped.hands[1].closed, gripped.hands[1].color, gripped.hands[1].radius], [true, 1, out1.radius], "the closed hand holds the same blob");
  assert.ok(gripped.hands[1].squeeze > 0.98, `and squeezes it: ${gripped.hands[1].squeeze}`);
  out.squeezed = await page.evaluate(() => { const hand = window.__SLIME_LAB__.hands[1]; return hand.blob.scale.x / hand.radius; });
  assert.ok(out.squeezed > 0.79 && out.squeezed < 0.81, `the blob in a closed hand is drawn a fifth smaller: ${out.squeezed}`);
  // The same view as the open hand a moment ago.
  await shot("slime-lab-grip.png");

  // A closed hand holds its blob through a whole swing, and after it.
  await play(1, rest, cocked, 0.5);
  await play(1, cocked, forward, 0.2);
  await play(1, forward, rest, 0.15);
  await play(1, rest, rest, 0.35);
  const held = await state();
  assert.deepEqual([held.thrown, held.hands[1].color, held.hands[1].closed], [0, 1, true], "a closed hand keeps its blob through a swing at 4.6 m/s and the stop after it");
  // Opened without moving, it lets nothing go: slime sticks, and is there for the next grip.
  await shape(1, "open");
  await play(1, rest, rest, 0.1);
  const sticky = await state();
  assert.deepEqual([sticky.thrown, sticky.hands[1].color, sticky.hands[1].closed], [0, 1, false], "a hand opened at rest keeps its blob");
  assert.ok(sticky.hands[1].squeeze < 0.5, "the blob swells back in the open hand");

  // The throw: closed again, swung back, then forward, and opened in full swing. The blob leaves
  // on the third frame the hand is read open, as fast as the hand was going when it opened.
  await shape(1, "fist");
  await play(1, rest, rest, 0.1);
  await play(1, rest, cocked, 0.5);
  out.gripSwing = await swing(1, cocked, forward, 14, 11);
  assert.deepEqual(out.gripSwing, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1], "one blob, as the hand opens in full swing");
  await play(1, forward, rest, 0.15);
  const thrown = await state();
  assert.deepEqual([thrown.thrown, thrown.flying, thrown.hands[1].color, thrown.hands[1].closed], [1, 1, -1, false], "one blob left the hand");
  out.handThrow = thrown.last;
  const handSpeed = speedOf(thrown.last);
  assert.ok(handSpeed > 5.7 && handSpeed < 6.3, `a swing at 4.6 m/s times the gain: ${thrown.last}`);
  await frames(150);
  const after = await state();
  assert.deepEqual([after.flying, after.splats], [0, 1], "and it landed");

  // A closed hand scoops too: the open hand dips, closes in the slime and goes deeper as a fist.
  const fistIn = [0.3, height - 0.01, -0.42];
  await play(1, rest, inPot, 0.5);
  const again = (await state()).hands[1];
  assert.deepEqual([again.color, again.pot, again.closed], [1, 1, false]);
  await shape(1, "fist");
  await play(1, inPot, fistIn, 0.15);
  const sunk = (await state()).hands[1];
  assert.deepEqual([sunk.pot, sunk.closed, sunk.color], [1, true, 1], "a fist in the pot is in the pot");
  await play(1, fistIn, fistIn, 0.2);
  const scooped = (await state()).hands[1];
  assert.ok(scooped.radius > sunk.radius + 0.008 && scooped.pot === 1, `and it takes more slime as it stays: ${sunk.radius} then ${scooped.radius}`);
  // An opening the headset reads late: the hand has swung, is stopping, and only then reads open.
  // The blob still leaves as fast as the swing was, not as slow as the hand now is.
  await play(1, fistIn, lifted, 0.35);
  await play(1, lifted, cocked, 0.5);
  await play(1, cocked, forward, 0.2);
  assert.deepEqual([(await state()).thrown, (await state()).hands[1].closed], [1, true], "still closed at the end of the swing: still holding");
  out.lateSwing = await swing(1, forward, rest, 11, 4);
  assert.deepEqual(out.lateSwing, [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2], "read open three frames into the stop, thrown two frames later");
  const late = await state();
  out.lateThrow = late.last;
  assert.ok(speedOf(late.last) > handSpeed * 0.95 && speedOf(late.last) < 6.3, `as fast as the swing, though the hand had slowed to a crawl: ${late.last} against ${thrown.last}`);
  await frames(150);
  assert.deepEqual([(await state()).flying, (await state()).splats], [0, 2], "and it landed too");

  // A closed hand that outruns the cameras in full swing has thrown.
  await play(1, rest, inPot, 0.5);
  await shape(1, "fist");
  await play(1, inPot, lifted, 0.4);
  await play(1, lifted, cocked, 0.5);
  const outrun = await page.evaluate(([from, to]) => {
    const lab = window.__SLIME_LAB__;
    const before = lab.state().thrown;
    window.swing(1, from, to.map((value, axis) => from[axis] + (value - from[axis]) * (10 / 14)), 10, 0);
    const seen = lab.state().thrown;
    lab.input.slots[1].hand.visible = false;
    lab.step(1 / 72);
    lab.step(1 / 72);
    const state = lab.state();
    return { before, seen, thrown: state.thrown, tracked: state.hands[1].tracked, color: state.hands[1].color, last: state.last };
  }, [cocked, forward]);
  assert.deepEqual([outrun.before, outrun.seen, outrun.thrown, outrun.tracked, outrun.color], [2, 2, 3, false, -1], "lost in full swing with a closed hand: thrown");
  assert.ok(speedOf(outrun.last) > 5.7 && speedOf(outrun.last) < 6.3, `at the speed it was seen swinging: ${outrun.last}`);
  await page.evaluate((at) => {
    const lab = window.__SLIME_LAB__;
    lab.input.slots[1].hand.visible = true;
    window.shape(1, "open");
    window.pose(1, at);
    for (let frame = 0; frame < 150; frame++) lab.step(1 / 72);
  }, rest);
  assert.deepEqual([(await state()).flying, (await state()).splats], [0, 3]);

  // An overhand throw: the closed hand goes back out of view, comes forward and opens where the
  // cameras do not see it, and is seen again already open, in full swing. Only a throw counts for
  // a hand that comes back open, and this is one.
  await play(1, rest, inPot, 0.5);
  await shape(1, "fist");
  await play(1, inPot, lifted, 0.4);
  await play(1, lifted, cocked, 0.5);
  const overhand = await page.evaluate(([from, to]) => {
    const lab = window.__SLIME_LAB__;
    lab.input.slots[1].hand.visible = false;
    for (let frame = 0; frame < 6; frame++) lab.step(1 / 72);
    const hidden = lab.state();
    lab.input.slots[1].hand.visible = true;
    window.shape(1, "open");
    // Seen again four frames into the swing forward, open from its first frame back.
    const thrown = window.swing(1, from.map((value, axis) => value + (to[axis] - value) * (4 / 14)), to, 10, 0);
    const state = lab.state();
    return { hidden: [hidden.hands[1].tracked, hidden.hands[1].color, hidden.hands[1].closed, hidden.thrown], thrown, color: state.hands[1].color, last: state.last };
  }, [cocked, forward]);
  assert.deepEqual(overhand.hidden, [false, 1, true, 3], "lost on the back-swing with a closed hand: still holding");
  assert.deepEqual(overhand.thrown, [3, 3, 4, 4, 4, 4, 4, 4, 4, 4], "back in view open and in full swing: thrown on its third frame back");
  assert.equal(overhand.color, -1);
  out.overhand = overhand.last;
  assert.ok(speedOf(overhand.last) > 5.7 && speedOf(overhand.last) < 6.3, `at the speed it came back swinging: ${overhand.last}`);
  await play(1, forward, rest, 0.15);
  await frames(150);
  assert.deepEqual([(await state()).flying, (await state()).splats], [0, 4], "and it landed");

  // Losing the hand at rest keeps the blob for when it is seen again.
  await play(1, rest, inPot, 0.5);
  await play(1, inPot, lifted, 0.4);
  await shape(1, "fist");
  await play(1, lifted, lifted, 0.1);
  await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    lab.input.slots[1].hand.visible = false;
    lab.step(1 / 72);
    lab.step(1 / 72);
  });
  const hidden = await state();
  assert.deepEqual([hidden.hands[1].tracked, hidden.hands[1].color, hidden.hands[1].closed, hidden.thrown], [false, 1, true, 4], "tracking lost at rest: still holding");
  // It opens where the cameras cannot see it, an arm relaxed at the player's side, and comes back
  // at the pace of a reach, 1.2 m/s: that is not a throw. The blob is there for the next grip.
  const reach = [[0.42, 1.05, 0.12], [0.36, 1.2, -0.05]];
  out.reach = await page.evaluate(([from, to]) => {
    const lab = window.__SLIME_LAB__;
    lab.input.slots[1].hand.visible = true;
    window.shape(1, "open");
    const thrown = window.swing(1, from, to, 14, 0);
    const hand = lab.state().hands[1];
    return { thrown, hand: [hand.tracked, hand.color, hand.closed, hand.pot] };
  }, reach);
  assert.deepEqual(out.reach, { thrown: Array(14).fill(4), hand: [true, 1, false, -1] }, "back in view open, slower than a throw: read as open, and nothing thrown");
  // It closes on its blob again, and is lost again.
  await shape(1, "fist");
  await play(1, reach[1], lifted, 0.4);
  await play(1, lifted, lifted, 0.1);
  await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    lab.input.slots[1].hand.visible = false;
    lab.step(1 / 72);
    lab.step(1 / 72);
  });
  const hiddenAgain = await state();
  assert.deepEqual([hiddenAgain.hands[1].tracked, hiddenAgain.hands[1].color, hiddenAgain.hands[1].closed, hiddenAgain.thrown], [false, 1, true, 4], "closed on it again and lost again: still holding");

  // ---- the big slingshot: one hand only lobs, two hands draw it
  // As the player sees it before taking it: the ball in its strap, a handle on each side.
  await view([0, 1.6, 0.1], [0, height + 0.12, -0.62]);
  await shot("slime-lab-handles.png");
  const pouch = await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    window.hand(0, "left");
    const handles = lab.sling.handles.map((handle) => handle.position.toArray());
    const ball = { at: lab.sling.ball.position.toArray(), radius: lab.sling.ball.scale.x, knob: lab.sling.handles[0].geometry.parameters.radius };
    // A grip away from the handles takes nothing.
    window.grip(0, [handles[0][0] - 0.3, handles[0][1], handles[0][2]]);
    const far = lab.sling.holders.length;
    window.open(0, [handles[0][0] - 0.3, handles[0][1], handles[0][2]]);
    window.grip(0, handles[0]);
    return { at: lab.sling.pouch.toArray(), handles, ball, far, held: lab.sling.holders.length };
  });
  assert.deepEqual([pouch.far, pouch.held], [0, 1], "only a grip on a handle takes the pouch");
  // The handles are on the sides of the ball, half sunk in its slime: two hands on them hold the ball itself.
  out.handles = pouch.handles.map((handle) => handle.map((value, axis) => value - pouch.ball.at[axis]));
  assert.ok(out.handles[0][0] < 0 && out.handles[1][0] > 0, "one handle on each side of the ball");
  for (const offset of out.handles) {
    const beyond = Math.hypot(...offset) - pouch.ball.radius;
    assert.ok(beyond > 0.01 && beyond < pouch.ball.knob * 0.6, `a handle's middle is just outside the ball, most of the way sunk in its side: ${beyond} m beyond a ball of ${pouch.ball.radius}`);
    assert.ok(Math.abs(offset[1]) < 1e-3 && Math.abs(offset[2]) < 1e-3, `and level with the ball's middle: ${offset}`);
  }
  const apart = pouch.handles[1][0] - pouch.handles[0][0];
  assert.ok(apart > 0.185 && apart < 0.195, `the two handles are 19 cm apart, a ball's width and a little: ${apart}`);
  // Where each hand ends with the pouch drawn back and down, toward the belly.
  const drawnTo = [pouch.at[0], pouch.at[1] - 0.14, pouch.at[2] + 0.42];
  const back = pouch.handles.map((handle) => [handle[0] - pouch.at[0] + drawnTo[0], drawnTo[1], drawnTo[2]]);
  await play(0, pouch.handles[0], back[0], 0.5, true);
  const alone = await state();
  assert.deepEqual([alone.sling.held, alone.sling.hands], [true, 1]);
  assert.ok(alone.sling.pull > 0.2 && alone.sling.pull < 0.22, `one hand cannot draw it past a short pull: ${alone.sling.pull}`);
  await page.evaluate((to) => window.open(0, to), back[0]);
  const lobbed = await state();
  assert.equal(lobbed.thrown, 5, "one hand letting go is a shot all the same");
  out.lob = Number(/^lance-pierre · ([\d.]+) m\/s$/.exec(lobbed.last)?.[1]);
  assert.ok(out.lob > 3 && out.lob < 4.5, `but only a lob: ${lobbed.last}`);
  assert.equal(lobbed.sling.ready, false, "the pouch is empty until it reloads");
  await page.evaluate(() => { for (let frame = 0; frame < 170; frame++) window.__SLIME_LAB__.step(1 / 72); });
  const reloaded = await state();
  assert.ok(reloaded.sling.ready && reloaded.splats === 5 && reloaded.sling.pull < 0.1, "it landed, the pouch is back and loaded");

  // Both hands: the right one comes back into view, still closed on its blob, and takes the other handle.
  const taken = await page.evaluate(([leftAt, rightAt]) => {
    const lab = window.__SLIME_LAB__;
    lab.input.slots[1].hand.visible = true;
    const handles = lab.sling.handles.map((handle) => handle.position.toArray());
    window.moveBoth([leftAt, rightAt], handles, 0.6, false);
    window.grip(0, handles[0]);
    window.grip(1, handles[1]);
    return { handles, hands: lab.sling.holders.length };
  }, [back[0], lifted]);
  assert.equal(taken.hands, 2, "a hand on each handle");
  await page.evaluate(([from, to]) => window.moveBoth(from, to, 0.6), [taken.handles, back]);
  const pulled = await state();
  assert.deepEqual([pulled.sling.held, pulled.sling.hands], [true, 2]);
  assert.ok(pulled.sling.pull > 0.4 && pulled.sling.path > 8, `two hands draw it, and the path shows: ${JSON.stringify(pulled.sling)}`);
  assert.deepEqual([pulled.thrown, pulled.hands[1].color, pulled.hands[1].closed], [5, 1, true], "the right hand kept its blob: drawing is not a throw");
  await view([0.75, 1.55, 0.45], [0, 1.12, -0.45]);
  await shot("slime-lab-pinch.png");
  // The same draw as the player sees it, looking down: a hand on each side of the ball.
  await view([0, 1.6, 0.12], drawnTo);
  await shot("slime-lab-draw.png");
  // One hand opening is enough to let it go; the other then opens on nothing.
  await page.evaluate((to) => window.open(0, to), back[0]);
  const fired = await state();
  assert.deepEqual([fired.thrown, fired.sling.hands, fired.sling.ready], [6, 0, false], "opening one hand fires");
  out.slingShot = fired.last;
  const fullDraw = Number(/^lance-pierre · ([\d.]+) m\/s$/.exec(fired.last)?.[1]);
  assert.ok(fullDraw > out.lob * 2, `a two-hand draw is another shot altogether: ${fired.last} against ${out.lob}`);
  await page.evaluate((to) => window.open(1, to), back[1]);
  assert.equal((await state()).thrown, 6);
  await page.evaluate(() => { for (let frame = 0; frame < 200; frame++) window.__SLIME_LAB__.step(1 / 72); });
  const letGo = await state();
  assert.equal(letGo.splats, 6, "the big ball landed");
  assert.deepEqual([letGo.thrown, letGo.hands[1].color, letGo.hands[1].closed], [6, 1, false], "the hand that let go of its handle, at rest, still has its blob");

  // A hand the headset loses is never a shot, and the other hand keeps the draw; a twitch is not a shot either.
  out.cancelled = await page.evaluate((to) => {
    const lab = window.__SLIME_LAB__;
    const handles = lab.sling.handles.map((handle) => handle.position.toArray());
    window.moveBoth(to, handles, 0.6, false);
    window.grip(0, handles[0]);
    window.grip(1, handles[1]);
    window.moveBoth(handles, to, 0.6);
    const held = lab.sling.holders.length;
    const full = lab.sling.pouch.distanceTo(lab.sling.centre);
    // The left hand drops out of sight for a moment: its grip holds.
    lab.input.slots[0].hand.visible = false;
    for (let frame = 0; frame < 10; frame++) lab.step(1 / 72);
    const blink = lab.sling.holders.length;
    // Then for good: it is off the pouch, which stays drawn in the right hand.
    for (let frame = 0; frame < 30; frame++) lab.step(1 / 72);
    const kept = lab.sling.holders.length;
    const still = lab.sling.pouch.distanceTo(lab.sling.centre);
    lab.input.slots[1].hand.visible = false;
    for (let frame = 0; frame < 40; frame++) lab.step(1 / 72);
    const dropped = lab.sling.holders.length;
    lab.input.slots[0].hand.visible = lab.input.slots[1].hand.visible = true;
    window.pose(0, to[0]);
    window.pose(1, to[1]);
    for (let frame = 0; frame < 60; frame++) lab.step(1 / 72);
    const rest = lab.sling.handles[0].position.toArray();
    window.grip(0, rest);
    window.move(0, rest, [rest[0], rest[1], rest[2] + 0.02], 0.1, true);
    window.open(0, [rest[0], rest[1], rest[2] + 0.02]);
    return { held, blink, kept, dropped, drawn: full > 0.4 && Math.abs(still - full) < 0.02 };
  }, back);
  assert.deepEqual(out.cancelled, { held: 2, blink: 2, kept: 1, dropped: 0, drawn: true });
  assert.equal((await state()).thrown, 6, "neither lost hands nor a 2 cm tug fired");

  // ---- a night of marmots: three rounds up the hill, from the gong to the dawn
  // Frames are stepped by hand (72 a second) and the night is seeded, so the same marmots come out every run.
  const POINTS = [10, 10, 10, 20, 20, 30, 30];
  const plural = (count, word) => `${count} ${word}${count > 1 ? "s" : ""}`;
  const moonsOf = (hits, came) => (came ? [0.4, 0.6, 0.8].filter((share) => hits / came >= share).length : 0);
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
  const steps = (frames) => page.evaluate((count) => { for (let frame = 0; frame < count; frame++) window.__SLIME_LAB__.step(1 / 72); }, frames);
  /**
   * Play the round on from here, to its end or until `crowd` marmots are out together. With `aim`,
   * a blob is thrown at every marmot as it comes out, as the mouse would. Returns the burrows
   * marmots were seen at, the most that were out together and the blobs thrown.
   */
  const playRound = (aim, crowd = 99) => page.evaluate(([throwing, enough]) => {
    const lab = window.__SLIME_LAB__;
    const seen = { used: [], most: 0, thrown: 0 };
    const aimed = new Set();
    while (lab.round.phase === "playing" && seen.most < enough) {
      let together = 0;
      lab.round.marmots.forEach((marmot, burrow) => {
        if (marmot.phase === "hidden") {
          aimed.delete(burrow);
          return;
        }
        together++;
        if (!seen.used.includes(burrow)) seen.used.push(burrow);
        if (!throwing || marmot.phase !== "rising" || aimed.has(burrow)) return;
        aimed.add(burrow);
        lab.throwAt(...lab.marmotAt(burrow));
        seen.thrown++;
      });
      seen.most = Math.max(seen.most, together);
      if (seen.most < enough) lab.step(1 / 72);
    }
    seen.used.sort();
    return seen;
  }, [aim, crowd]);
  const stored = () => page.evaluate(() => window.localStorage.getItem("graphysx.slime-lab.night.45"));
  /** The hill as the device keeps it, apart from the record. */
  const kept = () => page.evaluate(() => window.localStorage.getItem("graphysx.slime-lab.hill"));
  /** The lights round each burrow, whatever their colour: "o" is one, "O" one of the golden marmot's. */
  const signs = (hill) => hill.lights.map((lights) => lights.replace(/./g, (sign) => (/[0-9]/.test(sign) ? "o" : "O")));
  /**
   * What the hill owes the marmots hit so far, in the same signs: a light for each, three for the
   * golden one, and never more than 24 round a burrow.
   */
  const owed = () => page.evaluate(() => {
    const around = Array.from({ length: 7 }, () => "");
    for (const [burrow, golden] of window.__touched) around[burrow] = (around[burrow] + (golden ? "OOO" : "o")).slice(0, 24);
    return around;
  });
  const noted = () => page.evaluate(() => window.__touched.length);
  /** The standing player's view of the hill, and a view from above and behind, for the captures. */
  const STANDING = [[0, 1.6, 0], [0, 1.0, -4.5]];
  const ABOVE = [[0, 2.6, 1.6], [0, 0.9, -4.2]];

  await page.keyboard.press("KeyR");
  // All the slime thrown so far went on the slab, the discs and the ground: only a marmot lights the hill.
  assert.deepEqual([(await state()).hill.lit, await kept()], [0, null], "the hill is still dark, and nothing is kept yet");
  await view(...STANDING);
  await shot("slime-lab-hill-dark.png");
  // From here on every marmot hit is noted as the round counts it: its burrow, and whether it was the golden one.
  await page.evaluate(() => {
    const { round } = window.__SLIME_LAB__;
    const hit = round.hit.bind(round);
    window.__touched = [];
    round.hit = (burrow) => {
      const golden = round.marmots[burrow].golden;
      const points = hit(burrow);
      if (points > 0) window.__touched.push([burrow, golden]);
      return points;
    };
  });
  const disc = await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    const at = lab.world.targets[0].centre.toArray();
    lab.seedRounds(7);
    lab.throwAt(...lab.world.gong.centre.toArray());
    return at;
  });
  out.gong = await stepUntil("round.phase", { is: "countdown" }, 150);
  assert.ok(out.gong > 0, "a blob on the gong starts the countdown");
  const struck = await state();
  assert.deepEqual([struck.night.phase, struck.night.stage, struck.round.open], ["round", 0, [0, 1, 2]], "the night begins at the foot of the hill: its three near burrows");
  assert.equal(struck.round.banner, "Manche 1 sur 3 · le pied\n3");
  // A little over a second: the banner is on its second beat, not on the edge between two.
  await steps(80);
  const counting = await state();
  assert.deepEqual([counting.round.banner, counting.round.fieldClear, counting.splats], ["Manche 1 sur 3 · le pied\n2", true, 1], "the discs and the gong go down for the round");
  // A blob thrown where a disc stood flies on and lands on the hill: nothing is there to catch it.
  await page.evaluate((at) => window.__SLIME_LAB__.throwAt(...at), disc);
  assert.ok(await stepUntil("round.phase", { is: "playing" }, 160) > 0);
  const begun = await state();
  assert.deepEqual([begun.round.banner, begun.round.out.length, begun.hits], ["Manche 1 sur 3 · le pied\n0:45   ·   0 lueur", 0, 0]);
  /** The moon is the round's clock: as far on its way as the round is through its 45 seconds. */
  const moonTells = (now) => Math.abs(now.hill.moon - (1 - now.round.left / 45)) < 1e-9;
  assert.ok(moonTells(begun) && begun.hill.moon < 0.001, `the moon sets off as the round does: ${begun.hill.moon}`);

  // A marmot comes out; a blob thrown at it as it rises lands, scores its burrow and leaves it dizzy.
  assert.ok(await stepUntil("round.out", { has: "rising" }, 200) > 0, "the first marmot comes out");
  const first = (await state()).round.out[0];
  assert.deepEqual([first.golden, first.hittable], [false, false], "not hittable while only its ears show");
  assert.ok(first.burrow <= 2, `it comes out of a near burrow: ${first.burrow}`);
  await page.evaluate((burrow) => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.marmotAt(burrow)); }, first.burrow);
  assert.ok(await stepUntil("round.score", { above: 0 }, 200) > 0, "the blob meets the marmot");
  await steps(10);
  const bonked = await state();
  assert.equal(bonked.round.score, POINTS[first.burrow]);
  assert.deepEqual([bonked.round.hits, bonked.round.floating, bonked.round.out[0].phase, bonked.hits], [1, 1, "stunned", 0]);
  const seconds = Math.ceil(bonked.round.left);
  assert.equal(bonked.round.banner, `Manche 1 sur 3 · le pied\n0:${String(seconds).padStart(2, "0")}   ·   ${plural(bonked.round.score, "lueur")}`);
  // The marmot took the light down with it: one mushroom is lit by its burrow, in the colour of the
  // slime (the mouse throws from one pot then the other), and the device keeps it at once.
  assert.deepEqual([bonked.hill.lit, bonked.hill.drawn, signs(bonked.hill)], [1, 1, await owed()], "one marmot hit, one light, at its burrow");
  assert.match(bonked.hill.lights[first.burrow], /^[01]$/, "lime or magenta, as the pots are");
  assert.deepEqual(JSON.parse(await kept()), { v: 1, lit: bonked.hill.lights }, "the hill is written to the device at every touch");
  assert.ok(moonTells(bonked) && bonked.hill.moon > 0.01 && bonked.hill.toMoon[1] > idle.hill.toMoon[1], `the moon is on its way, and climbing: ${bonked.hill.moon}`);
  out.firstMarmot = { burrow: first.burrow, points: bonked.round.score };
  const hill = await page.evaluate((burrow) => window.__SLIME_LAB__.marmotAt(burrow), first.burrow);
  await view([hill[0] * 0.4, hill[1] + 1.1, hill[2] + 2.6], [hill[0], hill[1] + 0.25, hill[2]]);
  await shot("slime-lab-marmot.png");

  // Left alone, the next one goes back down: an escape, and no points.
  assert.ok(await stepUntil("round.escaped", { above: 0 }, 72 * 8) > 0, "an untouched marmot escapes");
  assert.equal((await state()).round.score, bonked.round.score);

  // The slingshot plays the round too.
  assert.ok(await stepUntil("round.out", { has: "rising" }, 300) >= 0);
  const second = (await state()).round.out.find((marmot) => marmot.phase === "rising");
  const loaded = (await state()).sling.color;
  await page.evaluate((burrow) => { const lab = window.__SLIME_LAB__; lab.slingAt(...lab.marmotAt(burrow)); }, second.burrow);
  assert.ok(await stepUntil("round.hits", { is: 2 }, 260) > 0, "a slingshot ball meets a marmot");
  const slung = await state();
  assert.match(slung.last, /^lance-pierre · \d/);
  assert.equal(slung.round.score, bonked.round.score + (second.golden ? 50 : POINTS[second.burrow]));
  // The light takes the colour of the slime whatever it is, the slingshot's here. The golden marmot's
  // three are kept as letters: a for the first colour, b for the second, and so on.
  assert.equal(
    slung.hill.lights[second.burrow].slice(second.burrow === first.burrow ? 1 : 0),
    second.golden ? String.fromCharCode(97 + loaded).repeat(3) : String(loaded),
    `the slingshot's ball was of colour ${loaded}: ${JSON.stringify(slung.hill.lights)}`,
  );
  assert.deepEqual([slung.hill.lit, signs(slung.hill)], [second.golden ? 4 : 2, await owed()]);

  // The rest of the round, a blob at every marmot: only the near burrows, two marmots at most.
  const foot = await playRound(true);
  assert.deepEqual([foot.used, foot.most], [[0, 1, 2], 2], "the foot of the hill: three burrows, one marmot then two, never three");
  const rested = await state();
  assert.deepEqual([rested.round.phase, rested.night.phase, rested.night.stage], ["results", "pause", 0], "the round is over and the night waits");
  const footRound = { score: rested.round.score, hits: rested.round.hits, came: rested.round.hits + rested.round.escaped };
  assert.ok(footRound.hits > 4 && footRound.score >= footRound.hits * 10, `blobs at rising marmots score: ${JSON.stringify(footRound)}`);
  assert.deepEqual([rested.night.glows, rested.night.hits, rested.night.out], [footRound.score, footRound.hits, footRound.came]);
  assert.equal(rested.round.banner, `Le pied : ${plural(footRound.score, "lueur")}\n${plural(footRound.hits, "marmotte")} sur ${footRound.came}\nLance sur le gong : manche 2, le flanc`);
  assert.equal(await stored(), null, "a round is not a night: no record yet");
  // The hill after the first round: a light for every marmot hit, three for a golden one, and only
  // round the three near burrows, where the round was played.
  assert.equal(await noted(), footRound.hits, "every marmot the round counts as hit was noted");
  assert.deepEqual(signs(rested.hill), await owed(), "a light for each marmot hit, three for the golden one");
  assert.deepEqual([rested.hill.lit, rested.hill.drawn], [(await owed()).join("").length, rested.hill.lit], "and the page draws them all");
  assert.ok(rested.hill.zones[0] > 0 && rested.hill.zones[1] === 0 && rested.hill.zones[2] === 0, `the foot of the hill lights up first: ${rested.hill.zones}`);
  assert.ok(rested.hill.moon > 0.999 && rested.hill.moon < 1.01, `the moon reaches the right ridge as the round ends: ${rested.hill.moon}`);
  assert.ok(rested.hill.pulse < 0.02, `nothing pulses during a round: ${rested.hill.pulse}`);

  // The pause: the discs and the gong are back, and the slab is there to paint for as long as one likes.
  await steps(72);
  const paused = await state();
  assert.deepEqual([paused.round.out.length, paused.round.fieldClear], [0, false], "everyone is back underground, the discs are back up");
  await view([0, 1.66, 0.75], [0, 1.05, -3.2]);
  await shot("slime-lab-pause.png");
  await steps(72 * 35);
  assert.ok((await state()).night.quiet > 35, "the pause counts the seconds without a throw");
  await page.evaluate(() => window.__SLIME_LAB__.throwAt(0.5, 1.9, -3.4));
  await steps(72 * 35);
  const painting = await state();
  assert.deepEqual([painting.night.phase, painting.night.stage], ["pause", 0], "seventy seconds in, a blob on the slab has kept the night going");
  assert.ok(painting.night.quiet > 34.9 && painting.night.quiet < 35.1, `the minute starts again at each throw: ${painting.night.quiet}`);
  assert.deepEqual([painting.hill.moon, painting.hill.dawn, painting.hill.lights], [0, 0, rested.hill.lights], "between two rounds the moon waits where it rises, and the hill stays as the round left it");
  assert.ok(Math.abs(painting.hill.pulse - 0.55) < 0.01, `what is lit pulses gently while the gong is awaited: ${painting.hill.pulse}`);

  // A blob on the gong starts the second round: the sides of the hill open.
  await page.evaluate(() => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.world.gong.centre.toArray()); });
  assert.ok(await stepUntil("round.phase", { is: "countdown" }, 150) > 0, "the gong ends the pause");
  const climbing = await state();
  assert.deepEqual([climbing.night.phase, climbing.night.stage, climbing.round.open], ["round", 1, [0, 1, 2, 3, 4]]);
  assert.equal(climbing.round.banner, "Manche 2 sur 3 · le flanc\n3");
  assert.ok(await stepUntil("round.phase", { is: "playing" }, 72 * 4) > 0);
  assert.equal((await state()).round.banner, `Manche 2 sur 3 · le flanc\n0:45   ·   ${plural(footRound.score, "lueur")}`, "the glows of the night carry on from the first round");
  const side = await playRound(true);
  assert.ok(side.used.every((burrow) => burrow <= 4) && side.used.some((burrow) => burrow >= 3), `five burrows, the sides among them: ${side.used}`);
  assert.ok(side.most <= 3, `three marmots at most: ${side.most}`);
  const flank = await state();
  const sideRound = { score: flank.round.score, hits: flank.round.hits, came: flank.round.hits + flank.round.escaped };
  assert.deepEqual([flank.night.phase, flank.night.glows], ["pause", footRound.score + sideRound.score]);
  assert.equal(flank.round.banner, `Le flanc : ${plural(sideRound.score, "lueur")}\n${plural(sideRound.hits, "marmotte")} sur ${sideRound.came} · ${plural(flank.night.glows, "lueur")} cette nuit\nLance sur le gong : manche 3, la crête`);
  assert.equal(await noted(), footRound.hits + sideRound.hits);
  assert.deepEqual(signs(flank.hill), await owed(), "the second round adds to what the first one lit");
  assert.ok(flank.hill.zones[0] > rested.hill.zones[0] && flank.hill.zones[1] > 0 && flank.hill.zones[2] === 0, `the side of the hill lights up in its turn, the ridge is still dark: ${flank.hill.zones}`);

  // Enter is the gong's stand-in on a keyboard: the third round opens the whole hill.
  await steps(72 * 2);
  await view(...ABOVE);
  await shot("slime-lab-hill-half.png");
  await page.keyboard.press("Enter");
  // One frame, for the banner to say it.
  await steps(1);
  const ridge = await state();
  assert.deepEqual([ridge.round.phase, ridge.night.stage, ridge.round.open, ridge.round.banner], ["countdown", 2, [0, 1, 2, 3, 4, 5, 6], "Manche 3 sur 3 · la crête\n3"]);
  assert.ok(await stepUntil("round.phase", { is: "playing" }, 72 * 4) > 0);
  const crowd = await playRound(true, 3);
  assert.equal(crowd.most, 3, "three marmots are out together on the ridge");
  await view([0, 1.66, 0.75], [0, 1.05, -3.2]);
  await shot("slime-lab-round.png");
  const top = await playRound(true);
  const everywhere = [...new Set([...crowd.used, ...top.used])];
  assert.ok(everywhere.some((burrow) => burrow >= 5), `the far burrows are in play: ${everywhere}`);

  // The dawn: glows added up, moons from the share of marmots hit, the record kept, the field as it was.
  await steps(72);
  const dawn = await state();
  const ridgeRound = { score: dawn.round.score, hits: dawn.round.hits, came: dawn.round.hits + dawn.round.escaped };
  const total = {
    glows: footRound.score + sideRound.score + ridgeRound.score,
    hits: footRound.hits + sideRound.hits + ridgeRound.hits,
    came: footRound.came + sideRound.came + ridgeRound.came,
  };
  assert.deepEqual([dawn.night.phase, dawn.night.short, dawn.round.out.length, dawn.round.fieldClear], ["dawn", false, 0, false]);
  assert.deepEqual([dawn.night.glows, dawn.night.hits, dawn.night.out], [total.glows, total.hits, total.came], "the night is its three rounds added up");
  assert.equal(dawn.night.moons, moonsOf(total.hits, total.came));
  assert.ok(dawn.night.moons >= 1, `a night played by arithmetic earns a moon: ${total.hits} of ${total.came}`);
  assert.deepEqual([dawn.night.record, dawn.night.fresh], [total.glows, true]);
  assert.equal(dawn.round.banner, `L’aube ! ${plural(total.glows, "lueur")}\n${plural(dawn.night.moons, "lune")} sur 3 · ${plural(total.hits, "marmotte")} sur ${total.came}\nNouveau record ! Encore une nuit ?`);
  assert.equal(await stored(), String(total.glows), "the best night is kept on the device");
  // The hill at dawn: all three zones have lights, every marmot hit has its own, and the sky begins to warm.
  assert.equal(await noted(), total.hits);
  assert.deepEqual(signs(dawn.hill), await owed(), "the hill holds the whole night");
  assert.deepEqual([dawn.hill.lit, dawn.hill.drawn], [(await owed()).join("").length, dawn.hill.lit]);
  assert.ok(dawn.hill.zones.every((share) => share > 0) && dawn.hill.lit < dawn.hill.room, `lights from the foot to the ridge after one night, and room for more: ${dawn.hill.zones}`);
  assert.deepEqual(JSON.parse(await kept()), { v: 1, lit: dawn.hill.lights });
  assert.ok(dawn.hill.dawn > 0.1 && dawn.hill.dawn < 0.25, `a second into the dawn, the sky has begun to warm: ${dawn.hill.dawn}`);
  out.night = { rounds: [footRound, sideRound, ridgeRound], ...total, moons: dawn.night.moons };
  await shot("slime-lab-night.png");
  // The banner as a standing player sees it: the result has to be read from there.
  await view([0, 1.6, 0], [0, 2.45, -3.6]);
  await shot("slime-lab-night-banner.png");
  // The result stays until the gong is struck again, long after the round's own ten seconds.
  await steps(72 * 20);
  const waiting = await state();
  assert.deepEqual([waiting.night.phase, waiting.round.phase, waiting.round.banner], ["dawn", "idle", dawn.round.banner]);
  // The dawn has come: the moon has set behind the right ridge, and everything that is lit pulses.
  assert.deepEqual([waiting.hill.dawn, waiting.hill.moon, waiting.hill.lights], [1, 1 + 0.12, dawn.hill.lights]);
  assert.ok(waiting.hill.toMoon[1] < 0 && waiting.hill.pulse > 0.99, `the moon is down and the hill pulses: ${waiting.hill.toMoon}, ${waiting.hill.pulse}`);
  await view(...STANDING);
  await shot("slime-lab-hill-dawn.png");

  // Another night from the gong's stand-in. Nothing is thrown: a minute of pause ends it where it is.
  await page.keyboard.press("Enter");
  await steps(1);
  const anew = await state();
  assert.deepEqual([anew.night.phase, anew.night.stage, anew.night.glows, anew.night.record, anew.night.fresh], ["round", 0, 0, total.glows, false]);
  assert.equal(anew.round.banner, "Manche 1 sur 3 · le pied\n3");
  assert.ok(await stepUntil("round.phase", { is: "playing" }, 72 * 4) > 0);
  const idleRound = await playRound(false);
  assert.deepEqual([idleRound.used, idleRound.thrown], [[0, 1, 2], 0]);
  const left = await state();
  assert.deepEqual([left.night.phase, left.round.score, left.round.hits], ["pause", 0, 0]);
  assert.equal(left.round.banner, `Le pied : 0 lueur\n0 marmotte sur ${left.round.escaped}\nLance sur le gong : manche 2, le flanc`);
  assert.deepEqual([left.hill.dawn, left.hill.lights], [0, dawn.hill.lights], "the night is back, and a round without a throw puts nothing out");
  await steps(72 * 59);
  assert.equal((await state()).night.phase, "pause", "fifty-nine seconds without a throw: still waiting");
  await steps(72 * 1.5);
  const ended = await state();
  assert.deepEqual([ended.night.phase, ended.night.short, ended.night.stage, ended.night.moons], ["dawn", true, 0, 0], "a minute without a throw ends the night");
  assert.equal(ended.round.banner, `La nuit s’achève : 0 lueur\n0 lune sur 3 · 0 marmotte sur ${left.round.escaped}\nRecord ${plural(total.glows, "lueur")} · encore une nuit ?`);
  assert.deepEqual([ended.night.record, await stored()], [total.glows, String(total.glows)], "a lesser night leaves the record alone");
  assert.ok(ended.hill.dawn > 0 && ended.hill.dawn < 0.2 && ended.hill.moon < 0, `a short night has its dawn too, and its moon goes down where it waited: ${ended.hill.dawn}, ${ended.hill.moon}`);
  assert.deepEqual(ended.hill.lights, dawn.hill.lights, "nothing is ever taken from the hill");
  // And the gong is there for the next one.
  await page.keyboard.press("Enter");
  assert.deepEqual([(await state()).round.phase, (await state()).night.phase], ["countdown", "round"]);

  out.state = await state();
  out.contextLosses = (await drawing()).losses;

  // ---- the hill is kept on the device: a reload finds what was lit
  const lastNight = out.state.hill;
  assert.deepEqual(JSON.parse(await kept()), { v: 1, lit: lastNight.lights }, "the device holds the hill as the page shows it");
  /** Open the lab again on this device, with these settings in its address. */
  const reopen = async (query = "") => {
    await page.goto(`${BASE}slime-lab.html${query}`, { waitUntil: "domcontentloaded", timeout: SMOKE_TIMEOUT });
    await page.waitForFunction(() => !!window.__SLIME_LAB__ && JSON.parse(window.render_game_to_text()).time > 0.3, null, { timeout: SMOKE_TIMEOUT });
    return state();
  };
  /** What the page's last frame cost, drawn from above with the whole hill in view. */
  const costFromAbove = async (capture) => {
    await view(...ABOVE);
    await shot(capture);
    return page.evaluate(() => window.__SLIME_LAB__.cost());
  };
  const found = await reopen();
  assert.deepEqual([found.hill.lights, found.hill.lit, found.hill.drawn, found.hill.zones], [lastNight.lights, lastNight.lit, lastNight.lit, lastNight.zones], "after a reload the hill is as the night left it");
  assert.deepEqual([found.night.phase, found.round.phase, found.night.record, found.hill.moon, found.hill.dawn], ["idle", "idle", total.glows, 0, 0], "no night is under way: the hill and the record are what is kept");
  await view(...STANDING);
  await shot("slime-lab-hill-kept.png");

  // A hill with every light on, written as the page writes it: what many nights lead to.
  const everyLight = ["011100111011020110000a1b", "b00b1111110010001b111001", "00000020b011000112a20011", "01000a101100a11110211a11", "00111000001b101110000000", "0aa000010120010100012001", "0b1100b0020b1b1111a101b0"];
  await page.evaluate((lit) => window.localStorage.setItem("graphysx.slime-lab.hill", JSON.stringify({ v: 1, lit })), everyLight);
  const full = await reopen();
  assert.deepEqual([full.hill.lights, full.hill.lit, full.hill.drawn, full.hill.zones], [everyLight, 168, 168, [1, 1, 1]], "a full hill is read back whole");
  const fullCost = await costFromAbove("slime-lab-hill-full.png");

  // A trial hill (?colline=essai) starts dark whatever the device holds, lights up like the other,
  // and leaves the device's hill alone.
  const trial = await reopen("?colline=essai");
  assert.deepEqual([trial.hill.kept, trial.hill.lit, trial.hill.drawn], [false, 0, 0], "a trial hill starts dark");
  out.trialChrome = await page.evaluate(() => ({
    hill: [...document.querySelectorAll('nav a[data-param="colline"]')].map((link) => [link.textContent, link.getAttribute("aria-current")]),
    other: [...new URL(document.querySelector('nav a[data-param="aide"][data-value="1"]').href).searchParams.entries()],
  }));
  assert.deepEqual(out.trialChrome, { hill: [["gardée", "false"], ["essai", "true"], ["pleine", "false"]], other: [["colline", "essai"], ["aide", "1"]] }, "the panel says so, and its other links keep the trial");
  const darkCost = await costFromAbove("slime-lab-hill-trial.png");
  // What a hill with all its 168 lights on adds to a frame, next to a dark one: the pools of light
  // on the ground, the halos and the galleries. The mushrooms are drawn lit or not.
  out.hillCost = { dark: darkCost, full: fullCost };
  assert.ok(fullCost.calls - darkCost.calls <= 3, `a lit hill is three draw calls more at most: ${JSON.stringify(out.hillCost)}`);
  assert.ok(fullCost.triangles - darkCost.triangles < 60_000, `and a few tens of thousands of triangles: ${JSON.stringify(out.hillCost)}`);
  await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    lab.manual(true);
    lab.seedRounds(7);
    lab.strikeGong();
  });
  assert.ok(await stepUntil("round.phase", { is: "playing" }, 72 * 5) > 0);
  assert.ok(await stepUntil("round.out", { has: "rising" }, 200) > 0);
  const riser = (await state()).round.out[0];
  await page.evaluate((burrow) => { const lab = window.__SLIME_LAB__; lab.throwAt(...lab.marmotAt(burrow)); }, riser.burrow);
  assert.ok(await stepUntil("round.score", { above: 0 }, 200) > 0);
  const tried = await state();
  assert.deepEqual([tried.hill.lit, tried.hill.lights[riser.burrow].length], [riser.golden ? 3 : 1, riser.golden ? 3 : 1], "a marmot hit lights the trial hill as it does the kept one");
  assert.deepEqual(JSON.parse(await kept()), { v: 1, lit: everyLight }, "and nothing of it reaches the device");

  // ?colline=pleine is a trial hill too, with every light on: where the hill is going, and the
  // worst case to read the frame rate on in the headset.
  const whole = await reopen("?colline=pleine");
  assert.deepEqual([whole.hill.kept, whole.hill.lit, whole.hill.drawn, whole.hill.zones], [false, 168, 168, [1, 1, 1]], "every light is on");
  assert.ok(whole.hill.lights.every((lights) => /^[012abc]{24}$/.test(lights) && /[a-c]/.test(lights)), `in the pots' colours for the most part, with golden ones round every burrow: ${JSON.stringify(whole.hill.lights)}`);
  assert.deepEqual(JSON.parse(await kept()), { v: 1, lit: everyLight }, "and the device's hill is as it was");

  // ?colline=neuve puts the device's hill out, once: the setting then leaves the address, so that
  // neither a reload nor one of the panel's links does it again. The record is another matter.
  const fresh = await reopen("?colline=neuve&manche=30");
  assert.deepEqual([fresh.hill.kept, fresh.hill.lit, fresh.hill.drawn, await kept()], [true, 0, 0, null], "the device's hill is dark again");
  out.freshChrome = await page.evaluate(() => ({
    address: window.location.search,
    hill: [...document.querySelectorAll('nav a[data-param="colline"]')].map((link) => [link.textContent, link.getAttribute("aria-current")]),
    other: [...new URL(document.querySelector('nav a[data-param="aide"][data-value="1"]').href).searchParams.entries()],
  }));
  assert.deepEqual(out.freshChrome, { address: "?manche=30", hill: [["gardée", "true"], ["essai", "false"], ["pleine", "false"]], other: [["manche", "30"], ["aide", "1"]] });
  assert.equal(await stored(), String(total.glows), "the record of the 45-second nights is still there");

  // Whatever the device holds, the page gives a hill that can be played: what it cannot read is
  // left dark, what it can read is lit.
  await page.evaluate(() => window.localStorage.setItem("graphysx.slime-lab.hill", '{"v":1,"lit":["0110",'));
  assert.equal((await reopen()).hill.lit, 0, "a hill cut short in the writing is a dark hill");
  await page.evaluate(() => window.localStorage.setItem("graphysx.slime-lab.hill", JSON.stringify({ v: 0, lit: ["0110"] })));
  assert.equal((await reopen()).hill.lit, 0, "so is one written in a form this page does not know");
  await page.evaluate(() => window.localStorage.setItem("graphysx.slime-lab.hill", JSON.stringify({ v: 1, lit: ["01?1", 7, "b", null] })));
  const mended = await reopen();
  assert.deepEqual([mended.hill.lights, mended.hill.drawn], [["011", "", "b", "", "", "", ""], 4], "a damaged one keeps the lights that can be read");
  out.hill = { night: lastNight.lights, lit: lastNight.lit, zones: lastNight.zones };
  await page.close();

  // ---- the first lab's release, kept to compare: ?prise=fouet
  // The blob leaves by itself on a fast swing, whatever the fingers do.
  const whip = await open();
  const whipped = () => whip.evaluate(() => JSON.parse(window.render_game_to_text()));
  const crack = (index, from, to, seconds) => whip.evaluate((args) => window.move(...args), [index, from, to, seconds]);
  await whip.goto(`${BASE}slime-lab.html?prise=fouet`, { waitUntil: "domcontentloaded", timeout: SMOKE_TIMEOUT });
  await whip.waitForFunction(() => !!window.__SLIME_LAB__ && JSON.parse(window.render_game_to_text()).time > 0.3, null, { timeout: SMOKE_TIMEOUT });
  out.whipChrome = await whip.evaluate(() => ({
    grip: [...document.querySelectorAll('nav a[data-param="prise"]')].map((link) => [link.textContent, link.getAttribute("aria-current"), new URL(link.href).searchParams.get("prise")]),
    // Another row's link changes its own setting and keeps this one.
    other: [...new URL(document.querySelector('nav a[data-param="avance"][data-value="70"]').href).searchParams.entries()],
  }));
  assert.deepEqual(out.whipChrome.grip, [["main fermée", "false", "main"], ["fouetté", "true", "fouet"]]);
  assert.deepEqual(out.whipChrome.other, [["prise", "fouet"], ["avance", "70"]]);
  assert.equal((await whipped()).hold, "fouet");
  await installHands(whip);

  // Dip, soak, lift: as with the grip.
  await crack(1, [0.3, 1.2, -0.42], inPot, 0.3);
  const whipTouched = (await whipped()).hands[1];
  assert.deepEqual([whipTouched.tracked, whipTouched.color, whipTouched.pot], [true, 1, 1], "the right pot gives its colour");
  await crack(1, inPot, inPot, 0.6);
  assert.ok((await whipped()).hands[1].radius > whipTouched.radius + 0.01, "a longer dip takes more slime");
  await crack(1, inPot, lifted, 0.35);
  const whipOut = (await whipped()).hands[1];
  assert.deepEqual([whipOut.pot, whipOut.thread, whipOut.color], [-1, true, 1], "a thread of slime still joins the pot and the hand");

  // Carrying it, even briskly, and a back-swing: the blob stays.
  await crack(1, lifted, high, 0.5);
  assert.equal((await whipped()).hands[1].thread, false, "the thread snapped as the hand moved away");
  await crack(1, high, cocked, 0.12);
  const whipReady = await whipped();
  assert.deepEqual([whipReady.thrown, whipReady.hands[1].color, whipReady.hands[1].armed], [0, 1, false], "a back-swing at 3 m/s neither throws nor arms");

  // A forward swing arms it; the blob leaves as the hand slows, with the speed of the swing.
  await crack(1, cocked, forward, 0.2);
  const whipSwinging = await whipped();
  assert.deepEqual([whipSwinging.thrown, whipSwinging.hands[1].armed], [0, true], "armed while the hand is still fast");
  await crack(1, forward, rest, 0.15);
  const whipThrown = await whipped();
  assert.deepEqual([whipThrown.thrown, whipThrown.flying, whipThrown.hands[1].color], [1, 1, -1], "one blob left the hand");
  out.whipThrow = whipThrown.last;
  const whipSpeed = speedOf(whipThrown.last);
  assert.ok(whipSpeed > 4.5 && whipSpeed < 8, `a 4.7 m/s swing times the gain: ${whipThrown.last}`);
  await whip.evaluate(() => { for (let frame = 0; frame < 150; frame++) window.__SLIME_LAB__.step(1 / 72); });
  const whipAfter = await whipped();
  assert.deepEqual([whipAfter.flying, whipAfter.splats], [0, 1], "and it landed");

  // A closed hand changes nothing here: the same swing throws the blob out of a fist.
  await crack(1, forward, inPot, 0.5);
  await crack(1, inPot, lifted, 0.4);
  await whip.evaluate(() => window.shape(1, "fist"));
  await crack(1, lifted, cocked, 0.5);
  const whipFist = await whipped();
  assert.deepEqual([whipFist.thrown, whipFist.hands[1].color, whipFist.hands[1].closed, whipFist.hands[1].squeeze], [1, 1, true, 0], "a fist is read, and holds nothing back: the blob is not squeezed");
  await crack(1, cocked, forward, 0.2);
  await crack(1, forward, rest, 0.15);
  const whipAgain = await whipped();
  assert.deepEqual([whipAgain.thrown, whipAgain.hands[1].color, whipAgain.hands[1].closed], [2, -1, true], "the whip throws it out of a closed hand");

  // Losing the hand at rest keeps the blob for when it is seen again.
  await whip.evaluate(() => window.shape(1, "open"));
  await crack(1, rest, inPot, 0.5);
  await crack(1, inPot, lifted, 0.4);
  await whip.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    lab.input.slots[1].hand.visible = false;
    lab.step(1 / 72);
    lab.step(1 / 72);
  });
  const whipHidden = await whipped();
  assert.deepEqual([whipHidden.hands[1].tracked, whipHidden.hands[1].color, whipHidden.thrown], [false, 1, 2], "tracking lost at rest: still holding");

  assert.deepEqual(outside, [], `no outside requests: ${outside.join(", ")}`);
  assert.deepEqual(errors, [], `no console errors: ${errors.join(" | ")}`);
  writeFileSync(path.join(ART, "slime-lab.json"), JSON.stringify(out, null, 2));
  console.log("slime lab smoke OK", JSON.stringify({ hand: out.handThrow, late: out.lateThrow, whip: out.whipThrow, sling: out.slingShot, night: `${out.night.glows} lueurs, ${out.night.moons} lune(s), ${out.night.hits}/${out.night.came}`, hill: `${out.hill.lit}/168 lumières, +${out.hillCost.full.calls - out.hillCost.dark.calls} appels et +${out.hillCost.full.triangles - out.hillCost.dark.triangles} triangles allumée` }));
} finally {
  await browser.close();
}
