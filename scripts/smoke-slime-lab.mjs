import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SMOKE_TIMEOUT, applySmokeTimeout, launchSmokeBrowser } from "./smoke-harness.mjs";

// The slime lab as a desktop browser meets it, then with hands placed joint by joint through the
// shared input rig. Headless Chromium has no immersive VR: this proves the page, the mouse
// stand-in and the gesture logic from tracked joints to slime on the wall. It does not prove how
// the gestures feel, how well a Quest tracks a real swing, or the headset frame rate.

const BASE = (process.env.SMOKE_BASE || "http://127.0.0.1:4173/").replace(/\/?$/, "/");
const ART = process.env.SMOKE_ARTIFACTS || path.resolve("output/smoke");
mkdirSync(ART, { recursive: true });
const origin = new URL(BASE).origin;

const errors = [];
const outside = [];
const browser = await launchSmokeBrowser();
const out = {};
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  applySmokeTimeout(page);
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!["data:", "blob:"].includes(url.protocol) && url.origin !== origin) outside.push(request.url());
  });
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
  out.chrome = await page.evaluate(() => ({
    status: document.querySelector("#status").textContent,
    enterHidden: document.querySelector("#enter").hidden,
    assist: [...document.querySelectorAll('nav a[data-param="aide"]')].map((link) => [link.textContent, link.getAttribute("aria-current"), new URL(link.href).searchParams.get("aide")]),
  }));
  assert.match(out.chrome.status, /Pas de VR ici/);
  assert.equal(out.chrome.enterHidden, true, "no Enter button where VR cannot start");
  assert.deepEqual(out.chrome.assist, [["aucune", "false", "0"], ["légère", "true", "0.5"], ["forte", "false", "1"]]);
  const idle = await state();
  assert.equal(idle.mode, "desktop");
  assert.equal(idle.splats + idle.flying + idle.thrown, 0, "nothing thrown before the player does anything");
  assert.ok(idle.sling.ready && !idle.sling.held);

  // ---- mouse stand-in: a click throws, slime lands, runs and stays
  await page.mouse.click(640, 250);
  assert.equal((await state()).flying, 1, "a click throws one blob");
  await page.evaluate(() => window.advanceTime(2500));
  const painted = await state();
  assert.equal(painted.flying, 0);
  assert.equal(painted.splats, 1, "it landed");
  assert.ok(painted.specks > 3, `the crown left small drops: ${painted.specks}`);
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

  // ---- hands, joint by joint
  await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    lab.manual(true);
    const Group = lab.input.group.constructor;
    const names = ["wrist", "thumb-metacarpal", "thumb-phalanx-proximal", "thumb-phalanx-distal", "thumb-tip"];
    for (const finger of ["index", "middle", "ring", "pinky"]) {
      for (const part of ["metacarpal", "phalanx-proximal", "phalanx-intermediate", "phalanx-distal", "tip"]) names.push(`${finger}-finger-${part}`);
    }
    // Offsets from the hollow of the hand, fingers hanging down as when reaching into a pot.
    const offsets = {
      "index-finger-phalanx-proximal": [-0.02, 0.03, -0.01],
      "pinky-finger-phalanx-proximal": [0.03, 0.03, 0],
      "middle-finger-tip": [0, -0.05, -0.02],
      "thumb-tip": [-0.03, -0.01, 0.03],
      "index-finger-tip": [-0.015, -0.045, -0.02],
      wrist: [0.01, 0.05, 0.09],
    };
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
      for (const name of names) {
        const offset = offsets[name] ?? [0.005, 0.02, 0.03];
        slot.hand.joints[name].position.set(point[0] + offset[0], point[1] + offset[1], point[2] + offset[2]);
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
    window.pinch = (index, start) => {
      const slot = lab.input.slots[index];
      slot.ray.dispatchEvent({ type: start ? "selectstart" : "selectend", data: slot.source });
      lab.step(1 / 72);
    };
    window.hand(1, "right");
    window.pose(1, [0.3, 1.2, -0.42]);
    lab.step(1 / 72);
  });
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

  // Carrying it, even briskly, and a back-swing: the blob stays.
  const high = [0.35, 1.35, -0.2];
  const cocked = [0.35, 1.45, 0.15];
  await play(1, lifted, high, 0.5);
  assert.equal((await state()).hands[1].thread, false, "the thread snapped as the hand moved away");
  await play(1, high, cocked, 0.12);
  const ready = await state();
  assert.deepEqual([ready.thrown, ready.hands[1].color, ready.hands[1].armed], [0, 1, false], "a back-swing at 3 m/s neither throws nor arms");

  // A forward swing arms it; the blob leaves as the hand slows, with the speed of the swing.
  const forward = [0.3, 1.6, -0.75];
  await play(1, cocked, forward, 0.2);
  const swinging = await state();
  assert.deepEqual([swinging.thrown, swinging.hands[1].armed], [0, true], "armed while the hand is still fast");
  await play(1, forward, [0.3, 1.58, -0.8], 0.15);
  const thrown = await state();
  assert.deepEqual([thrown.thrown, thrown.flying, thrown.hands[1].color], [1, 1, -1], "one blob left the hand");
  out.handThrow = thrown.last;
  const handSpeed = Number(/^main · ([\d.]+) m\/s$/.exec(thrown.last)?.[1]);
  assert.ok(handSpeed > 4.5 && handSpeed < 8, `a 4.7 m/s swing times the gain: ${thrown.last}`);
  await page.evaluate(() => { for (let frame = 0; frame < 150; frame++) window.__SLIME_LAB__.step(1 / 72); });
  const after = await state();
  assert.deepEqual([after.flying, after.splats], [0, 1], "and it landed");

  // Losing the hand at rest keeps the blob for when it is seen again.
  await play(1, forward, inPot, 0.5);
  await play(1, inPot, lifted, 0.4);
  await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    lab.input.slots[1].hand.visible = false;
    lab.step(1 / 72);
    lab.step(1 / 72);
  });
  const hidden = await state();
  assert.deepEqual([hidden.hands[1].tracked, hidden.hands[1].color, hidden.thrown], [false, 1, 1], "tracking lost at rest: still holding");

  // ---- slingshot with the other hand: pinch the pouch, pull, release
  const pouch = await page.evaluate(() => {
    const lab = window.__SLIME_LAB__;
    window.hand(0, "left");
    const at = lab.sling.pouch.toArray();
    window.pose(0, at, true);
    lab.step(1 / 72);
    // A pinch away from the pouch takes nothing.
    window.pose(0, [at[0] - 0.3, at[1], at[2]], true);
    lab.step(1 / 72);
    window.pinch(0, true);
    const far = lab.sling.holder !== null;
    window.pinch(0, false);
    window.pose(0, at, true);
    lab.step(1 / 72);
    window.pinch(0, true);
    return { at, far, held: lab.sling.holder !== null };
  });
  assert.deepEqual([pouch.far, pouch.held], [false, true], "only a pinch on the pouch takes it");
  const back = [pouch.at[0] + 0.02, pouch.at[1] - 0.12, pouch.at[2] + 0.3];
  await play(0, pouch.at, back, 0.5, true);
  const pulled = await state();
  assert.ok(pulled.sling.held && pulled.sling.pull > 0.3 && pulled.sling.path > 8, `the pouch follows the pinch: ${JSON.stringify(pulled.sling)}`);
  await view([0.7, 1.55, 0.35], [0, 1.2, -0.6]);
  await shot("slime-lab-pinch.png");
  await page.evaluate(() => window.pinch(0, false));
  const fired = await state();
  assert.equal(fired.thrown, 2, "releasing the pinch fires");
  out.slingShot = fired.last;
  assert.match(fired.last, /^lance-pierre · \d/);
  assert.equal(fired.sling.ready, false, "the pouch is empty until it reloads");
  await page.evaluate(() => { for (let frame = 0; frame < 170; frame++) window.__SLIME_LAB__.step(1 / 72); });
  const reloaded = await state();
  assert.ok(reloaded.sling.ready && reloaded.splats === 2 && reloaded.sling.pull < 0.08, "it landed, the pouch is back and loaded");

  // A pull cut short by lost tracking is never a shot; a twitch is not one either.
  out.cancelled = await page.evaluate((to) => {
    const lab = window.__SLIME_LAB__;
    const at = lab.sling.pouch.toArray();
    window.pose(0, at, true);
    lab.step(1 / 72);
    window.pinch(0, true);
    window.move(0, at, to, 0.3, true);
    const held = lab.sling.holder !== null;
    lab.input.slots[0].hand.visible = false;
    lab.step(1 / 72);
    lab.step(1 / 72);
    const dropped = lab.sling.holder === null;
    lab.input.slots[0].hand.visible = true;
    for (let frame = 0; frame < 60; frame++) lab.step(1 / 72);
    const rest = lab.sling.pouch.toArray();
    window.pose(0, rest, true);
    lab.step(1 / 72);
    window.pinch(0, true);
    window.move(0, rest, [rest[0], rest[1], rest[2] + 0.02], 0.1, true);
    window.pinch(0, false);
    return { held, dropped };
  }, back);
  assert.deepEqual(out.cancelled, { held: true, dropped: true });
  assert.equal((await state()).thrown, 2, "neither a lost pull nor a 2 cm tug fired");

  out.state = await state();
  out.contextLosses = (await drawing()).losses;
  assert.deepEqual(outside, [], `no outside requests: ${outside.join(", ")}`);
  assert.deepEqual(errors, [], `no console errors: ${errors.join(" | ")}`);
  writeFileSync(path.join(ART, "slime-lab.json"), JSON.stringify(out, null, 2));
  console.log("slime lab smoke OK", JSON.stringify({ hand: out.handThrow, sling: out.slingShot }));
} finally {
  await browser.close();
}
