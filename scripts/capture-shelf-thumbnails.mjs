import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

const OUTPUT = path.resolve("public/assets/shelf-thumbnails");
const PORT = Number(process.env.SHELF_THUMBNAIL_PORT || 4197);
const BASE = `http://127.0.0.1:${PORT}/?intro=0`;
const BROWSE_IDS = [
  "archive-device-lab",
  "archive-blender-level1",
  "archive-spline-flight",
  "archive-sky-selector",
  "archive-car-selector",
  "archive-sillage",
  "archive-rebond",
  "archive-duo",
  "archive-decale",
  "archive-fronde",
  "archive-harbor",
  "archive-impact",
  "archive-zombiekiller",
  "archive-ballz18-ai",
  "archive-xml-worlds",
  "archive-ballz-tracks",
  "archive-threejs-playground",
  "archive-dominus",
  "archive-cubz-menu",
  "archive-impreza-worlds",
  "archive-cubz-tracks",
  "archive-flightx",
  "archive-unity-arena",
  "archive-common-room",
  "archive-notes",
  "archive-native-intro",
  "ev3-robotics-lab",
  "archive-maison",
  "archive-voie-lactee",
  "archive-flock-planet",
  "archive-forces-garden",
  "archive-garage",
  "living-systems",
  "quarantine",
  "prefab-plaza",
  "glow-garden",
  "signal-outpost",
  "signal-trail",
  "physics-sketchbook",
];
const GAME_IDS = ["archive-great-slide", "archive-level1-2011", "archive-map1", "archive-skybox-spiral", "archive-world1"];
const requestedIds = new Set((process.env.SHELF_THUMBNAIL_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean));
const shouldCapture = (id) => requestedIds.size === 0 || requestedIds.has(id);

mkdirSync(OUTPUT, { recursive: true });
const server = await createServer({
  server: {
    host: "127.0.0.1",
    port: PORT,
    strictPort: true,
    // A development worktree may share the main checkout's dependency directory through a
    // junction. Vite resolves that real path before serving font files, so admit both roots.
    fs: { allow: [process.cwd(), path.resolve("../GraphysX-Web/node_modules")] },
  },
});
await server.listen();
const browser = await chromium.launch({ headless: true, args: ["--use-angle=swiftshader-webgl"] });

async function capture(id, shelf, selector) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
  const directFlight = id === "archive-flightx";
  const revival = id === "archive-device-lab" ? "device-lab" : id === "archive-blender-level1" ? "blender-level1" : id === "archive-spline-flight" ? "spline-flight" : id === "archive-sky-selector" ? "sky-selector" : id === "archive-car-selector" ? "car-selector" : id === "archive-sillage" ? "sillage" : id === "archive-rebond" ? "rebond" : id === "archive-duo" ? "duo" : id === "archive-decale" ? "decale" : id === "archive-fronde" ? "fronde" : id === "archive-harbor" ? "harbor" : id === "archive-impact" ? "impact" : id === "archive-zombiekiller" ? "zombiekiller" : id === "archive-ballz18-ai" ? "ballz18" : id === "archive-xml-worlds" ? "xml-worlds" : id === "archive-ballz-tracks" ? "tracks" : id === "archive-threejs-playground" ? "playground" : id === "archive-dominus" ? "dominus" : null;
  await page.goto(revival ? new URL(`?app=${revival}&view=models&intro=0`, BASE).href : directFlight ? new URL("?app=flightx&view=source&intro=0", BASE).href : BASE, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForFunction(() => Boolean(window.__GRAPHYSX_HOST__), null, { timeout: 60_000 });
  if (!directFlight && !revival) {
    await page.click(`.gx-welcome .gx-go-${shelf}`);
    await page.click('[data-collection="all"]');
    await page.waitForSelector(selector, { timeout: 60_000 });
  // Dispatch the click on the element rather than through pointer hit-testing: the shelves
  // have grown past the 360-pixel capture viewport, and a row inside the shelf's own scroll
  // container can be unreachable by Playwright's viewport check while being perfectly real.
  // Genuine clickability is the games/browse smokes' assertion, not this snapshot harness's.
    await page.$eval(selector, (element) => element.click());
  }
  await page.waitForFunction(() => (window.__GRAPHYSX__?.query({}).length ?? 0) > 0, null, { timeout: 60_000 });
  if (revival) {
    await page.waitForFunction(() => JSON.parse(window.render_game_to_text?.() || "{}").application?.ready, null, { timeout: 60000 });
    if (revival === "decale") await page.selectOption("[data-dc-board]", "7");
    if (revival === "fronde") await page.click("[data-mission=trio]");
    await page.evaluate(kind => {
      window.__GRAPHYSX__.pause(true);
      window.__GRAPHYSX__.step(2);
      window.__GRAPHYSX_HOST__.frameView(kind === "car-selector" ? [34.7, 407, -5.3] : kind === "sky-selector" ? [100, 180, -340] : kind === "zombiekiller" ? [25, 27, 30] : kind === "ballz18" ? [35, 46, -30] : kind === "playground" ? [68, 58, 72] : [55, 65, 80], kind === "car-selector" ? [30, 404, 0] : kind === "sky-selector" ? [0, 0, 0] : kind === "ballz18" ? [-12, 2, 32] : kind === "playground" ? [15, 14, 5] : [0, 2, 3], 0);
      if (kind === "sillage") window.__GRAPHYSX_HOST__.frameView([2, 11, 5], [0, 10, 0], 0);
      if (kind === "rebond") window.__GRAPHYSX_HOST__.frameView([0, 41, 6], [0, 0, 0], 0);
      if (kind === "duo") window.__GRAPHYSX_HOST__.frameView([0, 0, 8.4], [0, 0, 0], 0);
      if (kind === "decale") window.__GRAPHYSX_HOST__.frameView([0, 25, 6], [0, 0, 0], 0);
      if (kind === "fronde") window.__GRAPHYSX_HOST__.frameView([0, 17, 7], [0, 0, 1], 0);
      if (kind === "harbor") window.__GRAPHYSX_HOST__.frameView([15, 23, 31], [0, 1, 0], 0);
      if (kind === "impact") window.__GRAPHYSX_HOST__.frameView([14, 8, 19], [7.5, 1, 9], 0);
      if (kind === "device-lab") window.__GRAPHYSX_HOST__.frameView([5, 5, 7], [0, .4, 0], 0);
      if (kind === "car-selector") {
        const p = window.__GRAPHYSX__.query({ ids: ["selector-impreza"] })[0].position;
        window.__GRAPHYSX_HOST__.frameView([p[0] + 4, p[1] + 3, p[2] - 5], [p[0], p[1] + .2, p[2]], 0);
      }
      if (kind === "blender-level1") window.__GRAPHYSX_HOST__.frameView([58, 40, 52], [16, -1, -13], 0);
      if (kind === "spline-flight") window.__GRAPHYSX_HOST__.frameView([104, 64, 34], [32, 4, -33], 0);
    }, revival);
  }
  if (revival === "tracks") {
    await page.selectOption('[data-tracks-select]', 'level-steps');
    await page.evaluate(() => window.__GRAPHYSX_HOST__.frameView([95, 87, 110], [0, 28, 0], 0));
  }
  if (revival === "xml-worlds") {
    await page.selectOption('[data-xml-world]', 'testworld');
    await page.evaluate(() => window.__GRAPHYSX_HOST__.frameView([33, 19, 20], [13, 0, 0], 0));
  }
  if (id === "archive-cubz-menu") {
    await page.waitForSelector('[data-cubz-choice="7"]');
    await page.$eval('[data-cubz-choice="7"]', element => { element.click(); window.__GRAPHYSX__.pause(true); window.__GRAPHYSX__.step(3); });
    await page.evaluate(() => window.__GRAPHYSX_HOST__.frameView([12, 9, 16], [0, 3.4, 0], 0));
  }
  if (id === "archive-impreza-worlds") {
    await page.waitForFunction(() => JSON.parse(window.render_game_to_text?.() || "{}").application?.ready, null, { timeout: 120000 });
    await page.evaluate(() => { window.__GRAPHYSX__.pause(true); window.__GRAPHYSX__.step(2); window.__GRAPHYSX_HOST__.frameView([4, 2.7, 5], [0, .6, 0], 0); });
  }
  if (id === "archive-flightx") {
    await page.waitForFunction(() => window.__GRAPHYSX__?.query({ ids: ["flight-plane-model"] })[0]?.materialSlots?.length === 48, null, { timeout: 60000 });
    await page.evaluate(() => { window.__GRAPHYSX__.pause(true); window.__GRAPHYSX__.select([]); window.__GRAPHYSX_HOST__.frameView([3.3, 17.5, -3.7], [.2, 15.7, .65], 0); });
  }
  if (id === "archive-maison") {
    await page.waitForFunction(() => JSON.parse(window.render_game_to_text?.() || "{}").application?.ready, null, { timeout: 60000 });
    await page.evaluate(() => window.__GRAPHYSX_HOST__.frameView([12, 9, 15], [-2.8, 1.7, -.7], 0));
  }
  // Show reproducible interaction states, rather than an empty notepad or closed hinges.
  if (id === "archive-notes" || id === "archive-cubz-tracks") await page.click(".gx-archive-workbench summary");
  if (id === "archive-notes") {
    await page.waitForSelector('[data-archive-action="add-note"]');
    for (let index = 0; index < 12; index++) await page.$eval('[data-archive-action="add-note"]', element => element.click());
  }
  if (id === "archive-cubz-tracks") { await page.waitForSelector('[data-archive-action="open-panels"]'); await page.$eval('[data-archive-action="open-panels"]', element => element.click()); }
  // The Quarantine's whole subject is the infection spreading, and it does not begin until
  // the crowd's 3s conversion grace elapses — a 2.5s shot would be an all-pale crowd. Give it
  // long enough that several pursuers have converted and the green is visible.
  const settleMs = id === "quarantine" ? 7_000
    : id === "archive-world1" || id === "archive-map1" || id === "archive-level1-2011" || id === "archive-garage" ? 4_500
    : 2_500;
  await page.waitForTimeout(settleMs);
  // The editor is deliberately mounted over the same renderer after Browse opens a scene.
  // Capture the scene, not its authoring chrome: the renderer canvas is the one direct app
  // child we keep. This also strips the play HUD and win panel for course previews.
  await page.addStyleTag({ content: "#app > :not(canvas),.gx-display-settings{display:none!important}" });
  await page.locator("#app canvas").first().screenshot({
    path: path.join(OUTPUT, id === "archive-flightx" ? "archive-flightx-native-tvm.jpg" : id === "archive-maison" ? "archive-maison-visit.jpg" : `${id}.jpg`),
    type: "jpeg",
    quality: 84,
  });
  console.log(`captured ${id}`);
  await page.close();
}

/**
 * Cyber Race 1992 is a separate page with its own renderer, so its preview is taken from that
 * page rather than the platform canvas: the film's green tunnel with Peter just ahead of Jobe,
 * HUD hidden. Everything on screen is the game's own procedural rendering.
 */
// Three real course covers identify the relay without altering any game asset.
async function captureArcadeTour() {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.setContent('<style>body{margin:0;background:#8af3db;display:flex;gap:4px}img{width:calc((100vw - 8px)/3);height:100vh;object-fit:cover}</style>' +
    ["sillage", "rebond", "decale"].map(id => `<img src="http://127.0.0.1:${PORT}/assets/shelf-thumbnails/archive-${id}.jpg">`).join(""));
  await page.evaluate(() => Promise.all([...document.images].map(image => image.decode())));
  await page.screenshot({ path: path.join(OUTPUT, "arcade-tour.jpg"), quality: 91 });
  await page.close();
}

async function captureCyberRace() {
  const id = "cyber-race-1992";
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${PORT}/cyber-race.html`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForFunction(() => Boolean(window.cyberRace), null, { timeout: 60_000 });
  await page.evaluate(() => {
    const c = window.cyberRace;
    Object.assign(c.settings, { plan: 0, course: 1, level: 1, mode: 1, crosshair: false, sound: false });
    c.start();
    c.pilots[0].autopilot = true;
    c.advance(9);
    // Frame Peter a few lengths ahead, slightly off-axis, both on the race line.
    const [jobe, peter] = c.pilots;
    Object.assign(peter, { s: jobe.s + 6, prevS: jobe.s + 6, ox: jobe.ox + 3, oy: jobe.oy + 1.6, vx: 0, vy: 0 });
    for (const p of c.pilots) p.hud.clearMessage();
    c.advance(0.05);
    c.freeze(true);
    c.advance(0.01);
  });
  await page.addStyleTag({ content: "#huds,#divider,#toast,#film{display:none!important}" });
  await page.waitForTimeout(800);
  await page.locator("#race-canvas").screenshot({ path: path.join(OUTPUT, `${id}.jpg`), type: "jpeg", quality: 84 });
  console.log(`captured ${id}`);
  await page.close();
}

/**
 * The Math Lab page draws with `<llmx-stage>`, not the platform canvas: its preview is the
 * tangent example's stage alone, filling the frame, page chrome hidden.
 */
async function captureMathLab() {
  const id = "math-lab";
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  await page.goto(`http://127.0.0.1:${PORT}/math-lab.html`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.addStyleTag({ content: ".ml{display:block;padding:0;max-width:none}.ml>:not(.ml-view),.ml-view>:not(.ml-stage-box){display:none!important}"
    + ".ml-stage-box{position:fixed;inset:0;aspect-ratio:auto;height:auto;border:0;border-radius:0}" });
  // The chips are hidden for the shot; choose the example through the DOM.
  await page.$eval('.ml-chip[data-id="tangent"]', (chip) => chip.click());
  await page.waitForFunction(() => document.querySelector("main.ml")?.dataset.state === "drawn", null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUTPUT, `${id}.jpg`), type: "jpeg", quality: 84 });
  console.log(`captured ${id}`);
  await page.close();
}

/** Capture the actual standalone observatory, without the mission HUD. */
async function captureNacre() {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.goto(`http://127.0.0.1:${PORT}/?app=quest3`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__GRAPHYSX_QUEST3__?.visualReady);
  const jpeg = await page.evaluate(() => new Promise(resolve => {
    const host = window.__GRAPHYSX_QUEST3__.host;
    const off = host.subscribeAfterRender(() => {
      off();
      const preview = document.createElement("canvas"); preview.width = 640; preview.height = 360;
      preview.getContext("2d").drawImage(host.renderer.domElement, 0, 0, 640, 360);
      resolve(preview.toDataURL("image/jpeg", .84).split(",")[1]);
    });
  }));
  assert.deepEqual(errors, [], "The observatory preview must capture a healthy renderer");
  writeFileSync(path.join(OUTPUT, "nacre-quest3.jpg"), Buffer.from(jpeg, "base64"));
  console.log("captured nacre-quest3 from the rendered observatory");
  await page.close();
}

try {
  if (shouldCapture("nacre-quest3")) await captureNacre();
  if (shouldCapture("arcade-tour")) await captureArcadeTour();
  if (shouldCapture("cyber-race-1992")) await captureCyberRace();
  if (shouldCapture("math-lab")) await captureMathLab();
  for (const id of BROWSE_IDS) {
    if (!shouldCapture(id)) continue;
    const selector = id.startsWith("archive-") && id !== "archive-great-slide"
      ? `.gx-browse-row[data-scene-id="${id}"]`
      : `.gx-browse-row[data-starter-id="${id}"]`;
    await capture(id, "browse", selector);
  }
  for (const id of GAME_IDS) {
    if (!shouldCapture(id)) continue;
    await capture(id, "games", `.gx-shelf-row[data-course-id="${id}"]`);
  }
} finally {
  await browser.close();
  await server.close();
}
