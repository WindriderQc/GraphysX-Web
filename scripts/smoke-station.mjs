import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SMOKE_TIMEOUT, applySmokeTimeout, launchSmokeBrowser } from "./smoke-harness.mjs";

// Nestor VR's station page as a desktop browser meets it (lots NVR-C1 to NVR-C7, and the scene side of NVR-B3). Headless Chromium has no
// immersive VR, so this checks what can be checked off the headset: the page runs its own single
// loop, draws the star field, says in French that VR needs the Quest browser, hides the enter
// button, exposes its read-only probe and never asks another origin for anything. With a frozen
// clock (?at=) the Earth loads its maps and the subsolar point matches the date. Hands, pinches
// and 90 frames per second are accepted in the headset (validation V1), not here.

const BASE = (process.env.SMOKE_BASE || "http://127.0.0.1:4173/").replace(/\/?$/, "/");
const ART = process.env.SMOKE_ARTIFACTS || path.resolve("output/smoke");
mkdirSync(ART, { recursive: true });
const origin = new URL(BASE).origin;
const ISS_TLE_URL = "https://specialblend.ca/api/tle";
const ISS_TLE = [
  "ISS (ZARYA)",
  "1 25544U 98067A   26354.41562872  .00003729  00000+0  73459-4 0  9997",
  "2 25544  51.6318  98.3758 0006892 148.4938 211.6465 15.49931469600628",
].join("\n");
const ISS_TLE_OLD = [
  "1 25544U 98067A   26231.14690894  .00010553  00000-0  19587-3 0  9992",
  "2 25544  51.6332 348.4866 0007662  61.8697 298.3065 15.49503867581510",
].join("\n");

const errors = [];
const outside = [];
const browser = await launchSmokeBrowser();
const out = {};
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  applySmokeTimeout(page);
  // Each error says when and on which page it came: a lost WebGL context on leaving a page reads
  // like a broken shader otherwise.
  const since = performance.now();
  const note = (text) => errors.push(`${((performance.now() - since) / 1000).toFixed(1)} s, ${page.url().replace(origin, "")}: ${text}`);
  page.on("console", (message) => { if (message.type() === "error") note(message.text()); });
  page.on("pageerror", (error) => note(String(error)));
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (request.url() === ISS_TLE_URL && new URL(page.url()).searchParams.get("live") !== "core") return;
    if (!["data:", "blob:"].includes(url.protocol) && url.origin !== origin) outside.push(request.url());
  });
  // The ISS's elements come from the SBQC proxy of Celestrak; the smoke answers with a fixed
  // TLE (epoch 2026-12-20 09:58 UTC), so it never depends on the network.
  await page.route(ISS_TLE_URL, (route) => route.fulfill({ status: 200, contentType: "text/plain", headers: { "access-control-allow-origin": "*" }, body: ISS_TLE }));

  await page.goto(`${BASE}station.html?at=2026-12-20T23:30:00Z`, { waitUntil: "domcontentloaded", timeout: SMOKE_TIMEOUT });
  await page.waitForFunction(() => !!window.graphysxStation, null, { timeout: SMOKE_TIMEOUT });
  // The loop runs: frames keep arriving.
  await page.waitForFunction(() => window.graphysxStation.state().frames > 30, null, { timeout: SMOKE_TIMEOUT });
  const first = await page.evaluate(() => window.graphysxStation.state());
  await page.waitForTimeout(500);
  const second = await page.evaluate(() => window.graphysxStation.state());
  assert.ok(second.frames > first.frames, "the frame loop keeps running");
  assert.equal(second.lot, "NVR-C7");
  // Scale and real sky (after the first headset test): the Earth far and planet-sized, the Moon
  // in true proportion, the fleet a model (one station per machine since the eighth headset
  // test, so a wider span); ArtX's stars, figures and four planets placed.
  assert.deepEqual(second.scale, { earthRadius: 24, earthDistance: 100, moonRadius: 6.552, stationSpan: 7.2 });
  assert.equal(second.sky.figures, 5);
  assert.ok(second.sky.stars >= 60);
  assert.deepEqual(second.sky.planets.map((planet) => planet.id), ["mercury", "venus", "mars", "jupiter", "saturn"]); // Mercury added 24 Dec (seen unlabelled at the seat).
  // The real Milky Way (NASA SVS Deep Star Maps 2020) loads from this origin and shows.
  await page.waitForFunction(() => window.graphysxStation.state().sky.milkyWay === "shown", null, { timeout: SMOKE_TIMEOUT });
  // The real ISS: propagated from the TLE at the frozen clock, fresh (13.5 h old), on its orbit.
  await page.waitForFunction(() => window.graphysxStation.state().iss.latDeg !== null, null, { timeout: SMOKE_TIMEOUT });
  const issNow = await page.evaluate(() => window.graphysxStation.state().iss);
  assert.equal(issNow.status, "fresh");
  assert.equal(issNow.epoch, "2026-12-20T09:58:30.321Z");
  assert.equal(issNow.world.length, 3);
  assert.ok(Math.abs(issNow.latDeg) <= 51.7 && issNow.altKm > 380 && issNow.altKm < 460, `ISS ${JSON.stringify(issNow)}`);
  // Elements four months old are shown as stale; a malformed body is refused.
  assert.equal(await page.evaluate((text) => window.graphysxStation.setIssTle(text), ISS_TLE_OLD), true);
  await page.waitForFunction(() => window.graphysxStation.state().iss.status === "stale", null, { timeout: SMOKE_TIMEOUT });
  assert.equal(await page.evaluate(() => window.graphysxStation.setIssTle("pas un TLE")), false);
  assert.equal(await page.evaluate((text) => window.graphysxStation.setIssTle(text), ISS_TLE), true);
  out.iss = issNow;
  assert.ok(issNow.speedKmh > 27_000 && issNow.speedKmh < 28_200, `ISS speed ${issNow.speedKmh}`);
  // Its passes over home, searched a few positions per frame.
  await page.waitForFunction(() => window.graphysxStation.state().iss.passes?.next, null, { timeout: SMOKE_TIMEOUT });
  const passes = await page.evaluate(() => window.graphysxStation.state().iss.passes);
  assert.ok(passes.next.rise.atMs >= Date.parse("2026-12-20T23:30:00Z") - 1000 && passes.next.rise.atMs < passes.next.set.atMs, "the next pass is ahead");
  // Entry scene (lot NVR-C7): it starts in the dark and ends; a capture mid-way for the eye.
  assert.ok(first.intro < 1, `the entry scene is playing (${first.intro})`);
  // It opens on the Moon with the fleet beside it and the Earth behind, holds, then flies to the seat.
  assert.equal(first.nav.entering, true);
  assert.ok(Math.hypot(...first.eye) > 20, `the first view is away from the seat (${first.eye})`);
  await page.waitForFunction(() => window.graphysxStation.state().intro >= 0.3, null, { timeout: SMOKE_TIMEOUT });
  await page.screenshot({ path: path.join(ART, "station-intro.png") });
  await page.waitForFunction(() => window.graphysxStation.state().intro >= 0.75, null, { timeout: SMOKE_TIMEOUT });
  await page.screenshot({ path: path.join(ART, "station-intro-flight.png") });
  await page.waitForFunction(() => window.graphysxStation.state().intro >= 1 && !window.graphysxStation.state().nav.moving, null, { timeout: SMOKE_TIMEOUT });
  const landed = await page.evaluate(() => window.graphysxStation.state());
  assert.equal(landed.nav.home, true, "the arrival ends at the seat");
  assert.ok(Math.hypot(...landed.eye) < 0.001);
  await page.waitForFunction(() => window.graphysxStation.state().earth !== "loading", null, { timeout: SMOKE_TIMEOUT });
  // The HD surface (NASA Blue Marble 8K day, Black Marble 4K night), not the recovered fallback.
  assert.deepEqual(await page.evaluate(() => window.graphysxStation.state().earthMaps), { day: 8192, night: 4096 });
  const sky = await page.evaluate(() => window.graphysxStation.state());
  assert.equal(sky.earth, "ready", "Earth maps loaded from the same origin");
  assert.equal(sky.frozenAt, "2026-12-20T23:30:00.000Z");
  // 20 December, 23:30 UTC: the Sun is overhead near 23.4° S, over the western Pacific.
  assert.ok(Math.abs(sky.subsolar.latDeg + 23.4) < 0.3, `subsolar latitude ${sky.subsolar.latDeg}`);
  assert.ok(Math.abs(sky.subsolar.lonDeg + 173.0) < 1.5, `subsolar longitude ${sky.subsolar.lonDeg}`);
  assert.equal(second.pinches, 0, "no pinch without a headset");
  assert.equal(second.stars, undefined, "the invented star field is gone: the sky is the real one only");

  // Without WebXR the page settles on "unsupported", says so in French and hides the button.
  await page.waitForFunction(() => !["checking"].includes(document.body.dataset.xr ?? "checking"), null, { timeout: SMOKE_TIMEOUT });
  out.chrome = await page.evaluate(() => ({
    xr: document.body.dataset.xr,
    status: document.getElementById("station-status").textContent,
    buttonHidden: document.getElementById("station-enter").hidden,
    title: document.title,
    lang: document.documentElement.lang,
  }));
  assert.equal(out.chrome.xr, "unsupported");
  assert.match(out.chrome.status, /navigateur du Quest|HTTPS/);
  assert.equal(out.chrome.buttonHidden, true);
  assert.equal(out.chrome.lang, "fr");
  // 2 January 2027: "AgentX's data look disconnected": away from Core, the page says so and leads there.
  assert.match(await page.textContent("#station-public"), /AgentX|inventées/);
  assert.match(await page.getAttribute("#station-public a", "href"), /^https:\/\/[^/]+\/station$/);

  await page.screenshot({ path: path.join(ART, "station-desktop.png") });

  // Phone width: the chrome stays inside the viewport.
  await page.setViewportSize({ width: 390, height: 780 });
  await page.waitForTimeout(300);
  out.phone = await page.evaluate(() => {
    const box = document.querySelector(".station-chrome").getBoundingClientRect();
    return { left: box.left, right: box.right, width: window.innerWidth, scroll: document.documentElement.scrollWidth };
  });
  assert.ok(out.phone.left >= 0 && out.phone.right <= out.phone.width, "chrome fits a phone");
  assert.ok(out.phone.scroll <= out.phone.width, "no horizontal scroll");
  await page.screenshot({ path: path.join(ART, "station-phone.png") });

  // The station (lots NVR-C3, NVR-C4), framed on a screen with ?view=station. Without Core it
  // shows no telemetry: every reactor is grey. A test-only GPU payload then lights them through
  // the host API; a malformed one is refused.
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${BASE}station.html?at=2026-12-20T23:30:00Z&view=station&intro=0`, { waitUntil: "domcontentloaded", timeout: SMOKE_TIMEOUT });
  await page.waitForFunction(() => window.graphysxStation?.state().earth === "ready", null, { timeout: SMOKE_TIMEOUT });
  await page.waitForTimeout(800);
  const grey = await page.evaluate(() => window.graphysxStation.state().station);
  assert.equal(grey.live, "none");
  assert.equal(grey.pollCore, false);
  assert.ok(grey.modules >= 7, `modules: ${grey.modules}`);
  assert.equal(grey.reactors.length, 4, "one reactor per GPU of the map");
  // 24 Dec headset test: links stopped beside their boxes. Every end touches the box it plugs into.
  assert.deepEqual(new Set(grey.links.map((link) => link.kind)), new Set(["internet", "cable", "wifi"]), "three kinds of link");
  assert.ok(grey.links.length >= 13, `links: ${grey.links.length}`);
  for (const link of grey.links) for (const gap of link.gaps) assert.ok(gap < 0.004, `${link.kind} ${link.from} to ${link.to} stops ${gap} from its box`);
  assert.ok(grey.reactors.every((reactor) => reactor.label === "Sans télémétrie"), "no telemetry shown without Core");
  await page.screenshot({ path: path.join(ART, "station-grey.png") });
  const sample = { hosts: [
    { hostId: "UGAlien", state: "fresh", sampledAt: "2026-12-20T23:29:58Z", gpus: [
      { index: 0, name: "NVIDIA GeForce RTX 3090", utilizationPct: 87, vramUsedMiB: 21000, vramTotalMiB: 24576, temperatureC: 71 },
      { index: 1, name: "NVIDIA GeForce RTX 3090", utilizationPct: 0, vramUsedMiB: 1200, vramTotalMiB: 24576, temperatureC: 39 } ] },
    { hostId: "UGFrank", state: "stale", sampledAt: "2026-12-20T23:10:00Z" },
    { hostId: "UGBrutal", state: "fresh", sampledAt: "2026-12-20T23:29:58Z", gpus: [
      { index: 0, name: "NVIDIA GeForce RTX 5070 Ti", utilizationPct: 35, vramUsedMiB: 9000, vramTotalMiB: 16303, temperatureC: 52 } ] } ] };
  assert.equal(await page.evaluate((value) => window.graphysxStation.setGpuStatus(value), sample), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.setGpuStatus({ hosts: [{ hostId: "x", state: "fresh", gpus: [{}] }] })), false);
  assert.equal(await page.evaluate(() => window.graphysxStation.setLiveState({ contract: "nope" })), false);
  await page.waitForTimeout(600);
  const lit = await page.evaluate(() => window.graphysxStation.state().station.reactors);
  const label = (host, index) => lit.find((reactor) => reactor.hostId === host && reactor.index === index).label;
  assert.match(label("ugalien", 0), /87 % · 71 °C/);
  assert.match(label("ugalien", 1), /0 % · 39 °C/);
  assert.equal(label("ugfrank", 0), "Sans télémétrie", "a stale host carries no numbers");
  assert.match(label("ugbrutal", 0), /35 %/);
  await page.screenshot({ path: path.join(ART, "station-lit.png") });
  // The reactor state can be correct even when the card clips its last digits.
  const readings = await page.evaluate(() => {
    const drawn = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...args) {
      if (text.includes("°C")) drawn.push({ text, fits: Math.min(this.measureText(text).width, args[0] ?? Infinity) <= this.canvas.width - 2 * x });
      original.call(this, text, x, y, ...args);
    };
    try { window.graphysxStation.openModule("ugalien"); }
    finally { CanvasRenderingContext2D.prototype.fillText = original; }
    return drawn;
  });
  assert.equal(readings.length, 2);
  assert.match(readings[0].text, /20\.5\/24 Go$/);
  assert.match(readings[1].text, /1\.2\/24 Go$/);
  assert.ok(readings.every(row => row.fits), "the complete readings fit inside the card");
  await page.screenshot({ path: path.join(ART, "station-gpu.png") });
  await page.evaluate(() => window.graphysxStation.closeSatellite());
  out.station = { grey, lit };

  // Satellites (lot NVR-C5): a test-only orbit-live payload, enveloped the way Core answers.
  const generatedAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 120_000).toISOString();
  const orbit = { status: "success", data: { contract: "agentx.orbit-live/v1", generatedAt, expiresAt, satellites: [
    { id: "operations:gmail-triage", name: "Tri des courriels", scope: "host", hostId: "ugfrank", cadenceSeconds: 3600, observed: true, lastRunAt: generatedAt, lastResult: "success", nextRunAt: expiresAt },
    { id: "ugalien:probe", name: "Sonde", scope: "host", hostId: "ugalien", cadenceSeconds: 60, observed: true, lastRunAt: generatedAt, lastResult: "failure", nextRunAt: null },
    { id: "ugbrutal:copies", name: "Copies", scope: "host", hostId: "ugbrutal", cadenceSeconds: 86400, observed: false, lastRunAt: null, lastResult: "missed", nextRunAt: null },
    { id: "operations:backup", name: "Sauvegarde", scope: "fleet", hostId: null, cadenceSeconds: 86400, observed: true, lastRunAt: new Date(Date.parse(generatedAt) - 2.5 * 86_400_000).toISOString(), lastResult: "success", nextRunAt: new Date(Date.parse(generatedAt) + 0.5 * 86_400_000).toISOString() },
    { id: "operations:weekly", name: "Revue", scope: "fleet", hostId: null, cadenceSeconds: 604800, observed: false, lastRunAt: null, lastResult: "unknown", nextRunAt: null },
    { id: "core:unknown", name: "Inconnu", scope: "fleet", hostId: null, cadenceSeconds: null, observed: false, lastRunAt: null, lastResult: "unknown", nextRunAt: null } ] } };
  assert.equal(await page.evaluate((value) => window.graphysxStation.setOrbitState(value), orbit), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.setOrbitState({ contract: "agentx.orbit-live/v1", satellites: [] })), false);
  await page.waitForTimeout(1200);
  const sats = await page.evaluate(() => window.graphysxStation.state().satellites);
  assert.equal(sats.count, 6);
  assert.equal(sats.status, "available");
  assert.deepEqual(sats.byResult, { success: 2, failure: 1, missed: 1, unobserved: 2 }, "a missed run is not a job never seen (D1)");
  assert.equal(sats.flashing, 0, "a satellite seen for the first time does not flash");
  assert.equal(sats.skipping, 1, "the daily backup, last run two and a half days ago, let two passes go by: its dashed ring shows");
  // D1: a newer run of a known job lights its satellite (Core lists a run once it has finished).
  const later = new Date(Date.parse(generatedAt) + 30_000).toISOString();
  const rerun = structuredClone(orbit);
  rerun.data.generatedAt = later;
  rerun.data.satellites[0].lastRunAt = later;
  assert.equal(await page.evaluate((value) => window.graphysxStation.setOrbitState(value), rerun), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.state().satellites.flashing), 1, "the new run flashes");
  assert.equal(await page.evaluate((value) => window.graphysxStation.setOrbitState(value), rerun), true);
  // The flash fades on scene time; the same run sent again must not light it a second time.
  await page.waitForFunction(() => window.graphysxStation.state().satellites.flashing === 0, null, { timeout: SMOKE_TIMEOUT });
  assert.equal(await page.evaluate((value) => window.graphysxStation.setOrbitState(value), rerun), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.state().satellites.flashing), 0, "the same run flashes once");
  await page.screenshot({ path: path.join(ART, "station-satellites.png") });
  out.satellites = sats;

  // Gestures as calls (lot NVR-C6). The page opened at the station: a held satellite opens its
  // screen, unknown ids are refused, zoom stays within its caps, orbiting turns around the focus,
  // the Earth can be the focus, and the Moon is two seconds away.
  const opened = await page.evaluate(() => window.graphysxStation.state().nav);
  assert.equal(opened.focus, "station");
  assert.equal(await page.evaluate(() => window.graphysxStation.openSatellite("operations:gmail-triage")), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), "operations:gmail-triage");
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(ART, "station-screen.png") });
  // A module's fiche (pinching UGFrank), then the generators facing out of the modules.
  assert.equal(await page.evaluate(() => window.graphysxStation.openModule("ugfrank")), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), "module:ugfrank");
  assert.equal(await page.evaluate(() => window.graphysxStation.openModule("nope")), false);
  // Picking a machine brings the view to it, close enough that its district (its services) opens.
  await page.waitForFunction(() => window.graphysxStation.state().station.districts.includes("ugfrank") && !window.graphysxStation.state().nav.moving, null, { timeout: SMOKE_TIMEOUT });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(ART, "station-fiche.png") });
  await page.evaluate(() => window.graphysxStation.closeSatellite());
  assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), null);
  // devX is a pod of UGBrutal's district now, not a station: opening UGBrutal shows it.
  assert.equal(await page.evaluate(() => window.graphysxStation.openModule("ugbrutal")), true);
  await page.waitForFunction(() => window.graphysxStation.state().station.districts.includes("ugbrutal") && !window.graphysxStation.state().nav.moving, null, { timeout: SMOKE_TIMEOUT });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(ART, "station-district-ugbrutal.png") });
  await page.evaluate(() => window.graphysxStation.closeSatellite());
  // Core's live inventory (agentx.host-inventory/v1): one pod per stack, a stack's fiche lists its
  // containers, a refused answer changes nothing, and no inventory brings the map's services back.
  const inventory = {
    contract: "agentx.host-inventory/v1",
    generatedAt: new Date().toISOString(),
    hosts: [
      { id: "ugalien", observedAt: new Date().toISOString(), freshness: "current", stacks: [{ id: "ugalien/ollama", name: "Ollama", kind: "native", state: "online", members: [{ name: "ollama.service", state: "running" }] }] },
      { id: "ugbrutal", observedAt: new Date().toISOString(), freshness: "current", stacks: [{ id: "ugbrutal/devx", name: "devX", kind: "vm", state: "degraded", members: [{ name: "devX", state: "running" }] }] },
    ],
  };
  assert.equal(await page.evaluate(() => window.graphysxStation.setHostInventory({ contract: "nope" })), false);
  assert.equal(await page.evaluate((value) => window.graphysxStation.setHostInventory(value), inventory), true);
  assert.deepEqual(await page.evaluate(() => window.graphysxStation.state().inventory), [{ id: "ugalien", stale: false, stacks: 1 }, { id: "ugbrutal", stale: false, stacks: 1 }]);
  assert.equal(await page.evaluate(() => window.graphysxStation.openModule("devx")), false, "devX is the inventory's VM now");
  assert.equal(await page.evaluate(() => window.graphysxStation.openModule("stack:ugbrutal/devx")), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), "module:stack:ugbrutal/devx");
  await page.evaluate(() => window.graphysxStation.closeSatellite());
  assert.equal(await page.evaluate(() => window.graphysxStation.openModule("ugalien")), true);
  await page.waitForFunction(() => window.graphysxStation.state().station.districts.includes("ugalien") && !window.graphysxStation.state().nav.moving, null, { timeout: SMOKE_TIMEOUT });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(ART, "station-district-inventory.png") });
  await page.evaluate(() => window.graphysxStation.closeSatellite());
  assert.equal(await page.evaluate(() => window.graphysxStation.setHostInventory(null)), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.state().inventory), null);
  assert.equal(await page.evaluate(() => window.graphysxStation.openModule("devx")), true, "the map's devX is back");
  await page.evaluate(() => window.graphysxStation.closeSatellite());
  assert.equal(await page.evaluate(() => window.graphysxStation.openSatellite("nope")), false);
  // The machine pick turned the view to UGFrank: the zoom and orbit checks start from here.
  const picked = await page.evaluate(() => window.graphysxStation.state().nav);
  await page.evaluate(() => { window.graphysxStation.zoom(1000); });
  const limits = picked.limits;
  assert.equal(await page.evaluate(() => window.graphysxStation.state().nav.distance), limits.min);
  await page.evaluate(() => { window.graphysxStation.zoom(0.0001); window.graphysxStation.zoom(1.6); window.graphysxStation.orbit(1.2, 0.3); });
  const zoomed = await page.evaluate(() => window.graphysxStation.state().nav);
  assert.ok(Math.abs(zoomed.distance - limits.max / 1.6) < 1e-9, `zoom from the far cap: ${zoomed.distance}`);
  // Pitch goes nearly over the poles (24 Dec: every axis), far beyond this step.
  const expectedPitch = picked.pitch + 0.3;
  assert.ok(Math.abs(zoomed.yaw - picked.yaw - 1.2) < 1e-9 && Math.abs(zoomed.pitch - expectedPitch) < 1e-9, `orbit around the station ${JSON.stringify({ picked, zoomed })}`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(ART, "station-orbited.png") });
  assert.equal(await page.evaluate(() => window.graphysxStation.focusEarth()), true);
  await page.waitForFunction(() => { const nav = window.graphysxStation.state().nav; return nav.focus === "earth" && !nav.moving; }, null, { timeout: SMOKE_TIMEOUT });
  await page.screenshot({ path: path.join(ART, "station-earth-focus.png") });
  // Over the real ISS: orbit the Earth to the ISS's side and come close, the ISS between the eye
  // and the Earth's centre.
  await page.evaluate(() => {
    const state = window.graphysxStation.state();
    const [x, y, z] = state.iss.world;
    const centre = [0, 2.6, -10].map((value) => (value / Math.hypot(2.6, 10)) * 100);
    const d = [x - centre[0], y - centre[1], z - centre[2]];
    const length = Math.hypot(...d);
    window.graphysxStation.orbit(Math.atan2(d[0], d[2]) - state.nav.yaw, Math.asin(d[1] / length) - state.nav.pitch);
    window.graphysxStation.zoom(1e6);
  });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(ART, "station-iss.png") });
  // Pinching the ISS: it becomes the focus, level and close, with its card.
  assert.equal(await page.evaluate(() => window.graphysxStation.focusIss()), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), "iss");
  await page.waitForFunction(() => { const nav = window.graphysxStation.state().nav; return nav.focus === "iss" && !nav.moving; }, null, { timeout: SMOKE_TIMEOUT });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(ART, "station-iss-focus.png") });
  // 24 Dec, live test: "I back off to see its path and lose its card". It comes along, as large.
  const closeIss = await page.evaluate(() => window.graphysxStation.state());
  for (let grab = 0; grab < 3; grab += 1) {
    assert.equal(await page.evaluate(() => window.graphysxStation.dragHand("left", [-0.2, -0.2, -0.3], [-0.2, -0.2, -0.55]) && window.graphysxStation.dragHand("right", [0.2, -0.2, -0.3], [0.2, -0.2, -0.55])), true);
    await page.waitForFunction(() => window.graphysxStation.state().holds === 0, null, { timeout: SMOKE_TIMEOUT });
  }
  const farIss = await page.evaluate(() => window.graphysxStation.state());
  await page.screenshot({ path: path.join(ART, "station-iss-far.png") });
  // Flying carries the centre along: the way back is measured on the eye itself.
  const backedOff = Math.hypot(...farIss.eye.map((value, axis) => value - closeIss.eye[axis]));
  console.log("ISS card", closeIss.screenDegrees, farIss.screenDegrees, "eye", closeIss.eye, farIss.eye, "back", backedOff);
  assert.ok(backedOff > closeIss.nav.distance * 2, `backed off from the ISS by ${backedOff}`);
  assert.equal(farIss.screen, "iss");
  assert.ok(Math.abs(farIss.screenDegrees - closeIss.screenDegrees) < 1.5, `its card as large: ${closeIss.screenDegrees} then ${farIss.screenDegrees} degrees`);
  // 24 Dec, live test: "we don't see its path up to my house". It is drawn to the end of the next pass.
  await page.waitForFunction(() => window.graphysxStation.state().iss.homeWay?.complete, null, { timeout: SMOKE_TIMEOUT });
  const { homeWay, passes: comingPasses } = await page.evaluate(() => window.graphysxStation.state().iss);
  assert.equal(homeWay.shown, true);
  assert.ok(homeWay.minutes > 46 && homeWay.minutes < 24 * 60, `way to the next pass: ${homeWay.minutes} minutes`);
  console.log("ISS way home", homeWay.minutes, "min, highest", comingPasses.next.top.elDeg);
  // Seen from above home, its card still open.
  assert.equal(await page.evaluate(() => window.graphysxStation.focusHome()), true);
  await page.waitForFunction(() => { const nav = window.graphysxStation.state().nav; return nav.focus === "home" && !nav.moving; }, null, { timeout: SMOKE_TIMEOUT });
  for (let grab = 0; grab < 6; grab += 1) {
    assert.equal(await page.evaluate(() => window.graphysxStation.dragHand("left", [-0.2, -0.2, -0.3], [-0.2, -0.2, -0.55]) && window.graphysxStation.dragHand("right", [0.2, -0.2, -0.3], [0.2, -0.2, -0.55])), true);
    await page.waitForFunction(() => window.graphysxStation.state().holds === 0, null, { timeout: SMOKE_TIMEOUT });
  }
  assert.equal(await page.evaluate(() => window.graphysxStation.state().iss.homeWay.shown), true);
  await page.screenshot({ path: path.join(ART, "station-iss-way-home.png") });
  assert.equal(await page.evaluate(() => window.graphysxStation.back()), true);
  await page.waitForFunction(() => { const nav = window.graphysxStation.state().nav; return nav.focus === "iss" && !nav.moving; }, null, { timeout: SMOKE_TIMEOUT });
  // The Earth and the Moon at their true proportion: both on screen, with their card, and back.
  await page.evaluate(() => { window.graphysxStation.closeSatellite(); window.graphysxStation.focusEarth(); });
  await page.waitForFunction(() => { const nav = window.graphysxStation.state().nav; return nav.focus === "earth" && !nav.moving; }, null, { timeout: SMOKE_TIMEOUT });
  // 24 Dec, live test: "I can see both Moons at once". Every frame of the way there and back shows one at most.
  await page.evaluate(() => {
    window.moonsSeen = { both: 0, near: 0, far: 0 };
    const watch = () => {
      const { near, far } = window.graphysxStation.state().earthMoon.moons;
      if (near > 0.01 && far > 0.01) window.moonsSeen.both += 1;
      else if (near > 0.99) window.moonsSeen.near += 1;
      else if (far > 0.99) window.moonsSeen.far += 1;
      window.requestAnimationFrame(watch);
    };
    watch();
  });
  assert.equal(await page.evaluate(() => window.graphysxStation.focusEarthMoon()), true);
  await page.waitForFunction(() => { const nav = window.graphysxStation.state().nav; return nav.focus === "system" && !nav.moving; }, null, { timeout: SMOKE_TIMEOUT });
  const pair = await page.evaluate(() => { const { earthMoon, screen, eye, scale } = window.graphysxStation.state(); return { earthMoon, screen, eye, scale }; });
  assert.equal(pair.screen, "earth-moon");
  assert.ok(pair.earthMoon.distanceKm > 356_000 && pair.earthMoon.distanceKm < 407_000, `Moon at ${pair.earthMoon.distanceKm} km`);
  assert.ok(pair.earthMoon.earths >= 26 && pair.earthMoon.earths <= 31, `${pair.earthMoon.earths} Earths between them`);
  await page.waitForTimeout(400);
  assert.deepEqual(pair.earthMoon.moons, { near: 0, far: 1 });
  await page.screenshot({ path: path.join(ART, "station-earth-moon.png") });
  assert.equal(await page.evaluate(() => window.graphysxStation.back()), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.back()), true);
  await page.waitForFunction(() => { const nav = window.graphysxStation.state().nav; return nav.focus === "iss" && !nav.moving; }, null, { timeout: SMOKE_TIMEOUT });
  const moonsSeen = await page.evaluate(() => window.moonsSeen);
  assert.ok(moonsSeen.both === 0 && moonsSeen.near > 0 && moonsSeen.far > 0, `one Moon at a time ${JSON.stringify(moonsSeen)}`);
  await page.evaluate(() => window.graphysxStation.closeSatellite());
  // Home: down to Québec City's light.
  assert.equal(await page.evaluate(() => window.graphysxStation.focusHome()), true);
  await page.waitForFunction(() => { const nav = window.graphysxStation.state().nav; return nav.focus === "home" && !nav.moving; }, null, { timeout: SMOKE_TIMEOUT });
  await page.screenshot({ path: path.join(ART, "station-home.png") });
  assert.equal(await page.evaluate(() => window.graphysxStation.focusEarth()), true);
  await page.waitForFunction(() => { const nav = window.graphysxStation.state().nav; return nav.focus === "earth" && !nav.moving; }, null, { timeout: SMOKE_TIMEOUT });
  // Far out behind the seat, looking back at the Earth: the Moon shows as a ball, in proportion.
  await page.evaluate(() => {
    const nav = window.graphysxStation.state().nav;
    window.graphysxStation.orbit(-nav.yaw, Math.asin(-32 / Math.hypot(32, 122)) - nav.pitch);
    window.graphysxStation.zoom(1e-6);
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(ART, "station-moon-ball.png") });
  assert.equal(await page.evaluate(() => window.graphysxStation.surface()), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.state().nav.moving), true);
  await page.waitForFunction(() => { const nav = window.graphysxStation.state().nav; return nav.home && !nav.moving; }, null, { timeout: SMOKE_TIMEOUT });
  const back = await page.evaluate(() => window.graphysxStation.state().nav);
  assert.equal(back.focus, "earth");
  await page.screenshot({ path: path.join(ART, "station-moon.png") });
  assert.equal(await page.evaluate(() => window.graphysxStation.surface()), false, "already on the Moon");
  // From the Moon, a ray at the ground picks nothing: the pinch orbits. A dive goes back.
  assert.equal((await page.evaluate(() => window.graphysxStation.aim([0, 0, 0], [0, -1, 0]))).mode, "turn");
  assert.equal(await page.evaluate(() => window.graphysxStation.dive()), true);
  await page.waitForFunction(() => { const nav = window.graphysxStation.state().nav; return nav.focus === "station" && !nav.moving; }, null, { timeout: SMOKE_TIMEOUT });
  out.nav = { opened, zoomed, back };
  // 23 Dec: every axis. At the fleet, a move shifts the eye along the view without turning it, and
  // never further than three spans; the gestures are explained on « Aide ».
  await page.waitForTimeout(200);
  const before = await page.evaluate(() => window.graphysxStation.state());
  assert.equal(await page.evaluate(() => window.graphysxStation.move(1, 0.5, 0)), true);
  await page.waitForTimeout(200);
  const after = await page.evaluate(() => window.graphysxStation.state());
  const shifted = Math.hypot(...after.eye.map((value, index) => value - before.eye[index]));
  assert.ok(Math.abs(shifted - Math.hypot(1, 0.5)) < 0.05, `the eye moved ${shifted.toFixed(3)} m`);
  assert.ok(Math.abs(after.nav.yaw - before.nav.yaw) < 1e-6 && Math.abs(after.nav.distance - before.nav.distance) < 1e-6, "a move does not turn or zoom");
  await page.evaluate(() => window.graphysxStation.move(1000, 0, 0));
  assert.ok(Math.hypot(...(await page.evaluate(() => window.graphysxStation.state().pivot))) <= 7.2 * 3 + 1e-3, "never further than three spans");
  // 24 Dec, live test: "both hands: me, my vehicle; one hand: the object I chose; nothing chosen: me".
  // Checked with made-up pinching hands. Nothing chosen: one hand moves without turning.
  const settled = () => page.waitForFunction(() => window.graphysxStation.state().holds === 0 && !window.graphysxStation.state().nav.moving, null, { timeout: SMOKE_TIMEOUT });
  const navAnd = () => page.evaluate(() => { const { nav, eye, pivot, facing } = window.graphysxStation.state(); return { nav, eye, pivot, facing }; });
  await page.evaluate(() => window.graphysxStation.back());
  await settled();
  assert.equal(await page.evaluate(() => window.graphysxStation.dive()), true);
  await settled();
  assert.equal(await page.evaluate(() => window.graphysxStation.state().selected), "station", "a jump chooses its subject");
  await page.evaluate(() => window.graphysxStation.letGo());
  const start = await navAnd();
  assert.equal(await page.evaluate(() => window.graphysxStation.dragHand("left", [-0.2, -0.2, -0.4], [0, -0.1, -0.4])), true);
  await settled();
  const slid = await navAnd();
  const walked = Math.hypot(...slid.eye.map((value, index) => value - start.eye[index]));
  // 1 January 2027, live test: "with one hand it is very, very sensitive". Near its own pace, no longer the sky's.
  assert.ok(walked > 0.1 && walked < 0.5, `with nothing chosen, one hand moves the observer a step: ${walked.toFixed(2)} m`);
  assert.ok(Math.abs(slid.nav.yaw - start.nav.yaw) < 1e-9 && Math.abs(slid.nav.pitch - start.nav.pitch) < 1e-9 && Math.abs(slid.nav.distance - start.nav.distance) < 1e-9, "and only moves");
  assert.equal(await page.evaluate(() => window.graphysxStation.state().chosenSign), false, "nothing chosen: no sign");
  // The station chosen: one hand still only moves (1 January 2027: "whatever the situation, ahead, back,
  // up, down, to the sides; in translation"). Both hands turn, sideways and over.
  await page.evaluate(() => window.graphysxStation.choose("station"));
  await page.waitForFunction(() => window.graphysxStation.state().chosenSign, null, { timeout: SMOKE_TIMEOUT });
  await page.screenshot({ path: path.join(ART, "station-chosen.png") });
  const withBoth = async (left, right) => {
    assert.equal(await page.evaluate(([l, r]) => window.graphysxStation.dragHand("left", ...l) && window.graphysxStation.dragHand("right", ...r), [left, right]), true);
    await settled();
    return navAnd();
  };
  const same = (a, b) => ["yaw", "pitch", "distance"].every((part) => Math.abs(a.nav[part] - b.nav[part]) < 1e-9);
  for (const [hand, from, to] of [["right", [0.1, 0, -0.4], [0.15, -0.3, -0.4]], ["left", [-0.1, 0, -0.4], [-0.35, 0.03, -0.4]], ["right", [0.1, 0, -0.5], [0.1, 0.03, -0.3]]]) {
    const was = await navAnd();
    assert.equal(await page.evaluate(([h, a, b]) => window.graphysxStation.dragHand(h, a, b), [hand, from, to]), true);
    await settled();
    const is = await navAnd();
    const went = Math.hypot(...is.eye.map((value, index) => value - was.eye[index]));
    assert.ok(went > 0.2 && went < 3, `one hand moves the observer: ${went.toFixed(2)} m`);
    assert.ok(same(is, was) && JSON.stringify(is.facing) === JSON.stringify(was.facing), `and never turns ${JSON.stringify([was, is])}`);
  }
  const level = await navAnd();
  // 2 January 2027, in the headset: "the new axis is the wrong one; we must think rotation in the three
  // axes". Hands on a steering wheel lean the view; wrists rolled back together go over the subject.
  const wheel = await withBoth([[-0.2, -0.2, -0.4], [-0.2, -0.05, -0.4]], [[0.2, -0.2, -0.4], [0.2, -0.35, -0.4]]);
  const leaned = await page.evaluate(() => window.graphysxStation.state().lean);
  assert.ok(leaned > 0.3, `a wheel turned clockwise leans the scene clockwise: ${leaned}`);
  // What the view turns about is taken anew as the hands begin; the eye itself stays.
  assert.ok(Math.hypot(...wheel.eye.map((value, index) => value - level.eye[index])) < 0.01, `and moves nothing ${JSON.stringify([level.eye, wheel.eye])}`);
  await page.screenshot({ path: path.join(ART, "station-leaned.png") });
  assert.equal(await page.evaluate(() => window.graphysxStation.straighten()), true);
  await page.waitForFunction(() => Math.abs(window.graphysxStation.state().lean) < 1e-6, null, { timeout: SMOKE_TIMEOUT });
  const headUp = await navAnd();
  assert.ok(Math.hypot(...headUp.eye.map((value, index) => value - wheel.eye[index])) < 0.002, "head up again, without leaving the place");
  const grips = [[-0.2, -0.2, -0.4], [-0.2, -0.2, -0.4], 0.5, null, 0.5], other = grips.map((part) => Array.isArray(part) ? [-part[0], part[1], part[2]] : part);
  const turnedLeft = await withBoth(grips, other);
  assert.ok(turnedLeft.nav.pitch - headUp.nav.pitch > 0.25, `both wrists go over the subject ${JSON.stringify([headUp.nav, turnedLeft.nav])}`);
  assert.ok(Math.abs(turnedLeft.nav.distance - headUp.nav.distance) < 1e-4, "and only go over it");
  await page.screenshot({ path: path.join(ART, "station-tipped.png") });
  // Both spread: closer, nothing else.
  assert.equal(await page.evaluate(() => window.graphysxStation.dragHand("left", [-0.1, -0.2, -0.4], [-0.3, -0.2, -0.4]) && window.graphysxStation.dragHand("right", [0.1, -0.2, -0.4], [0.3, -0.2, -0.4])), true);
  await settled();
  const spread = await navAnd();
  assert.ok(turnedLeft.nav.distance / spread.nav.distance > 2, `both hands zoom ${turnedLeft.nav.distance} to ${spread.nav.distance}`);
  assert.ok(Math.abs(spread.nav.yaw - turnedLeft.nav.yaw) < 1e-9 && Math.abs(spread.nav.pitch - turnedLeft.nav.pitch) < 1e-9, "and only zoom");
  // 24 Dec, in the headset: "we lost too much navigation with both hands". They also turn (like a wheel
  // lying flat), rise (both up or down) and slide (both sideways), each without the others. Live test of
  // the same day: "as if we controlled our own position, not an object": up and down moves the eye.
  /** The observer's own upright, whichever way the view leans. */
  const uprightOf = ({ facing: { yaw: y, tilt: t, roll: r } }) => {
    const across = -Math.sin(r), ahead = Math.sin(t) * Math.cos(r);
    return [across * Math.cos(y) + ahead * Math.sin(y), Math.cos(t) * Math.cos(r), -across * Math.sin(y) + ahead * Math.cos(y)];
  };
  const along = (move, axis) => move.reduce((sum, value, index) => sum + value * axis[index], 0);
  const between = (a, b) => b.eye.map((value, index) => value - a.eye[index]);
  const twisted = await withBoth([[-0.2, -0.2, -0.4], [-0.173205, -0.2, -0.3]], [[0.2, -0.2, -0.4], [0.173205, -0.2, -0.5]]);
  // Round the observer's own upright, the station as far.
  assert.ok(Math.hypot(...between(spread, twisted)) > 0.25 * spread.nav.distance * 0.7 && Math.abs(along(between(spread, twisted), uprightOf(spread))) < 0.002 && Math.abs(twisted.nav.distance - spread.nav.distance) < 1e-4, `turning the pair turns the view ${JSON.stringify([spread.nav, twisted.nav])}`);
  assert.deepEqual(twisted.pivot, spread.pivot, "a turn does not slide");
  const raised = await withBoth([[-0.2, -0.2, -0.4], [-0.2, -0.05, -0.4]], [[0.2, -0.2, -0.4], [0.2, -0.05, -0.4]]);
  assert.ok(along(between(raised, twisted), uprightOf(twisted)) > 0.1, `the hands raise the universe, the eye goes down ${JSON.stringify([twisted.eye, raised.eye])}`);
  // Straight down for the observer: along their own upright, which the view's tilt leans here.
  const upright = uprightOf(twisted);
  const step = between(twisted, raised);
  const down = -along(step, upright);
  assert.ok(Math.abs(down - Math.hypot(...step)) < 0.002, `straight down ${JSON.stringify([step, upright])}`);
  assert.ok(["yaw", "pitch", "distance"].every((part) => Math.abs(raised.nav[part] - twisted.nav[part]) < 1e-9), "without turning or zooming");
  const together = await withBoth([[-0.25, -0.2, -0.4], [-0.1, -0.2, -0.4]], [[0.1, -0.2, -0.4], [0.25, -0.2, -0.4]]);
  assert.ok(Math.hypot(...together.pivot.map((value, index) => value - raised.pivot[index])) > 0.1, "both sideways slides the view");
  assert.ok(Math.abs(together.nav.yaw - raised.nav.yaw) < 1e-9 && Math.abs(together.nav.pitch - raised.nav.pitch) < 1e-9, "a slide does not turn");
  // Right over the top: the subject stays in the middle of the picture.
  await page.evaluate(() => window.graphysxStation.orbit(0, Math.PI / 2));
  await page.evaluate(() => window.graphysxStation.zoom(0.2));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(ART, "station-over-the-top.png") });
  // Pressed against home, pushing with both hands backs off to the whole Earth.
  assert.equal(await page.evaluate(() => window.graphysxStation.focusHome()), true);
  await settled();
  const globeAway = async () => Math.hypot(...(await navAnd()).eye.map((value, index) => value - [0, 25.16, -96.78][index]));
  for (let push = 0; push < 6 && await globeAway() <= 48; push += 1) await withBoth([[-0.2, -0.2, -0.3], [-0.2, -0.2, -0.65]], [[0.2, -0.2, -0.3], [0.2, -0.2, -0.65]]);
  await page.screenshot({ path: path.join(ART, "station-stepped-back.png") });
  assert.ok(await globeAway() > 48, "the whole globe in view");
  // "It is not easy to make the Earth turn": both wrists, as on grips, go round it like a station in orbit,
  // over the pole and down the other side.
  assert.equal(await page.evaluate(() => window.graphysxStation.focusEarth()), true);
  await settled();
  assert.equal(await page.evaluate(() => window.graphysxStation.state().selected), "earth");
  await withBoth([[-0.25, -0.2, -0.4], [-0.1, -0.2, -0.4]], [[0.1, -0.2, -0.4], [0.25, -0.2, -0.4]]);
  assert.equal(await page.evaluate(() => window.graphysxStation.state().selected), "earth", "a flight leaves it chosen");
  assert.equal(await page.evaluate(() => window.graphysxStation.focusEarth()), true);
  await settled();
  const orbitFrom = await navAnd();
  const orbitAway = await globeAway();
  let orbitGrabs = 0;
  const outward = ({ eye }) => [eye[0], eye[1] - 25.16, eye[2] + 96.78].map((value) => value / orbitAway);
  let swept = 0, orbitLast = orbitFrom;
  for (; orbitGrabs < 12 && swept < 2.6; orbitGrabs += 1) {
    const now = await withBoth(grips, other);
    assert.ok(Math.abs(await globeAway() - orbitAway) < 0.01, "always as far from the Earth's centre");
    swept += Math.acos(Math.min(1, along(outward(orbitLast), outward(now))));
    orbitLast = now;
    if (Math.abs(swept - Math.PI / 2) < 0.5) await page.screenshot({ path: path.join(ART, "station-earth-pole.png") });
  }
  assert.ok(swept >= 2.6 && along(outward(orbitFrom), outward(orbitLast)) < -0.8, `over the pole to the other side: ${swept} rad in ${orbitGrabs} grabs`);
  console.log("Earth orbit", orbitGrabs, "grabs for", (swept * 180 / Math.PI).toFixed(0), "degrees");
  await page.screenshot({ path: path.join(ART, "station-earth-other-side.png") });
  // Back from the second view of the Earth, then from the first.
  for (let view = 0; view < 2; view += 1) {
    assert.equal(await page.evaluate(() => window.graphysxStation.back()), true);
    await settled();
  }
  out.hands = { slid: slid.eye, turned: turnedLeft.nav, spread: spread.nav.distance };
  assert.equal(await page.evaluate(() => window.graphysxStation.back()), true);
  await settled();
  assert.equal(await page.evaluate(() => window.graphysxStation.state().nav.focus), "station");
  assert.equal(await page.evaluate(() => window.graphysxStation.help()), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), "help");
  await page.screenshot({ path: path.join(ART, "station-help.png") });
  await page.evaluate(() => window.graphysxStation.help());
  assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), null);
  assert.equal(await page.evaluate(() => window.graphysxStation.back()), true, "Retour leaves the moved view");
  await page.waitForFunction(() => !window.graphysxStation.state().nav.moving, null, { timeout: SMOKE_TIMEOUT });
  assert.equal(await page.evaluate(() => window.graphysxStation.dive()), true);
  await page.waitForFunction(() => { const nav = window.graphysxStation.state().nav; return nav.focus === "station" && !nav.moving; }, null, { timeout: SMOKE_TIMEOUT });
  assert.deepEqual(await page.evaluate(() => window.graphysxStation.state().pivot), [0, 0, 0], "a new visit starts centred");
  // 24 Dec, live test: "the same for my station: go round it easily, to see it from every angle". Both
  // hands, from a little further away, where the Moon behind it used to push the view aside.
  assert.equal(await page.evaluate(() => window.graphysxStation.state().selected), "station");
  await page.evaluate(() => window.graphysxStation.zoom(0.6));
  await page.waitForTimeout(200);
  const fleetAt = async () => page.evaluate(() => window.graphysxStation.fleetInView());
  const tourFrom = await fleetAt();
  const tour = async (name, from, to, grabs) => {
    for (let grab = 0; grab < grabs; grab += 1) {
      await withBoth(from, to);
      const seen = await fleetAt();
      assert.ok(Math.hypot(seen[0] - tourFrom[0], seen[1] - tourFrom[1]) < 0.01, `the station stays where it was seen, ${name}: ${tourFrom} then ${seen}`);
    }
    await page.screenshot({ path: path.join(ART, `station-tour-${name}.png`) });
  };
  await tour("behind", [[-0.2, -0.2, -0.4], [-0.173205, -0.2, -0.3]], [[0.2, -0.2, -0.4], [0.173205, -0.2, -0.5]], 4);
  await tour("above", [[-0.2, -0.3, -0.4], [-0.2, -0.1, -0.4]], [[0.2, -0.1, -0.4], [0.2, -0.3, -0.4]], 1);
  await tour("below", [[-0.2, -0.1, -0.4], [-0.2, -0.3, -0.4]], [[0.2, -0.3, -0.4], [0.2, -0.1, -0.4]], 2);
  assert.equal(await page.evaluate(() => window.graphysxStation.dive()), true, "« Station » straightens the view");
  await settled();

  // Real clouds (NVR-B3, scene side): a same-origin image with Core's meta replaces the fixed map
  // and is shown dated and attributed; a malformed meta or another origin is refused.
  const cloudMeta = { status: "success", data: { acquiredAt: "2026-12-20T15:00:00Z", expiresAt: "2026-12-20T21:00:00Z", stale: false, width: 2048, height: 1024, mimeType: "image/png", attribution: "Contains modified EUMETSAT data" } };
  assert.equal(await page.evaluate(() => window.graphysxStation.state().clouds.source), "fixed");
  assert.equal(await page.evaluate((meta) => window.graphysxStation.setCloudMap("/assets/station/earth-clouds-4k.jpg", { ...meta, data: { ...meta.data, stale: "x" } }), cloudMeta), false);
  assert.equal(await page.evaluate((meta) => window.graphysxStation.setCloudMap("https://example.invalid/clouds.png", meta), cloudMeta), false);
  assert.equal(await page.evaluate((meta) => window.graphysxStation.setCloudMap("/assets/station/earth-clouds-4k.jpg", meta), cloudMeta), true);
  const clouds = await page.evaluate(() => window.graphysxStation.state().clouds);
  assert.deepEqual(clouds, { source: "core", acquiredAt: "2026-12-20T15:00:00.000Z", stale: false, attribution: "Contains modified EUMETSAT data" });
  await page.waitForFunction(() => document.getElementById("station-readout")?.textContent?.includes("Contains modified EUMETSAT data"), null, { timeout: SMOKE_TIMEOUT });
  out.clouds = clouds;

  // ?demo=1: made-up satellites and reactors, labelled DÉMO, to try the headset without Core.
  await page.goto(`${BASE}station.html?at=2026-12-20T23:30:00Z&view=station&intro=0&demo=1`, { waitUntil: "domcontentloaded", timeout: SMOKE_TIMEOUT });
  await page.waitForFunction(() => window.graphysxStation?.state().earth === "ready", null, { timeout: SMOKE_TIMEOUT });
  await page.waitForFunction(() => document.getElementById("station-readout")?.textContent?.startsWith("DÉMO"), null, { timeout: SMOKE_TIMEOUT });
  const demoState = await page.evaluate(() => window.graphysxStation.state());
  // Mode buttons toggle one option each and keep the others.
  const modes = await page.evaluate(() => [...document.querySelectorAll("#station-modes a")].map((link) => ({ text: link.textContent, pressed: link.getAttribute("aria-pressed"), href: link.getAttribute("href") })));
  assert.deepEqual(modes, [
    { text: "Démo", pressed: "true", href: "/station.html?at=2026-12-20T23%3A30%3A00Z&view=station&intro=0" },
    { text: "Sans intro", pressed: "true", href: "/station.html?at=2026-12-20T23%3A30%3A00Z&view=station&demo=1" },
    { text: "Départ à la station", pressed: "true", href: "/station.html?at=2026-12-20T23%3A30%3A00Z&intro=0&demo=1" },
  ]);
  assert.equal(demoState.demo, true);
  assert.equal(demoState.satellites.count, 10);
  assert.equal(demoState.satellites.status, "available");
  assert.ok(demoState.station.reactors.every((reactor) => reactor.label !== "Sans télémétrie"), "demo reactors are lit");
  // Tenth headset test: one set of time marks, the fleet's clock; no clock per machine.
  assert.deepEqual(demoState.satellites.clocks, ["fleet"]);
  assert.equal(await page.evaluate(() => window.graphysxStation.pulseSatellite("demo:modeles")), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.pulseSatellite("nope")), false);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(ART, "station-demo.png") });
  out.demo = demoState.satellites;

  // V3D-C1/C2: the dock on made-up data (300 tasks), walked with the keyboard alone.
  const dockDemo = demoState.dock;
  assert.equal(dockDemo.demo, true);
  assert.equal(dockDemo.status, "available");
  assert.ok(dockDemo.waitingCount > 0 && dockDemo.sas.length === Math.min(24, dockDemo.waitingCount), `sas ${JSON.stringify(dockDemo.sas)}`);
  assert.ok(dockDemo.sasTones.every((tone) => tone === "blocked" || tone === "review"));
  assert.ok(dockDemo.piles.length > 0 && dockDemo.arms.length === 1 && dockDemo.tankers >= 2);
  assert.equal(dockDemo.bareLines, 0, "24 Dec, live test: no wireframe on the dock; the tankers stand on rails now");
  assert.ok(dockDemo.drawCalls <= 80, `dock draw calls ${dockDemo.drawCalls}`);
  await page.keyboard.press("r");
  const ribbonFirst = await page.evaluate(() => document.activeElement?.dataset?.id);
  assert.equal(ribbonFirst, `dock:task:${dockDemo.sas[0]}`, "R goes to the ribbon, Core's first decision");
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), ribbonFirst);
  const dockCard = await page.evaluate(() => ({ hidden: document.getElementById("dock-card").hidden, link: document.querySelector("#dock-card a")?.getAttribute("href") }));
  assert.deepEqual(dockCard, { hidden: false, link: `/pipeline?task=${dockDemo.sas[0]}` });
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), null);
  await page.keyboard.press("Tab");
  assert.ok((await page.evaluate(() => window.graphysxStation.state().dock.focus))?.startsWith("dock:"), "the focus ring follows Tab");
  assert.match(await page.evaluate(() => document.getElementById("dock-summary").textContent), /^Démo, données fictives\. \d+ décisions? t'attend/);
  assert.equal(await page.evaluate(() => window.graphysxStation.focusDock()), true);
  await page.waitForFunction(() => { const state = window.graphysxStation.state(); return !state.nav.moving && state.dock.level !== "glance"; }, null, { timeout: SMOKE_TIMEOUT });
  await page.screenshot({ path: path.join(ART, "station-dock.png") });
  // 24 Dec, live test: "I don't even know what the arm is". Its card says so first.
  const armShown = dockDemo.arms[0].id;
  assert.equal(await page.evaluate((id) => window.graphysxStation.openDockItem(id), armShown), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), armShown);
  assert.match(await page.evaluate(() => document.getElementById("dock-card").textContent), /L'agent de code d'UGAlien.*Ce bras, c'est une IA locale qui programme sur UGAlien/s);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(ART, "station-dock-arm.png") });
  await page.evaluate(() => window.graphysxStation.closeSatellite());
  // 24 Dec, live test: "MCP Inbox, when I press it, takes me to the Earth". From the side where the
  // Earth is right behind the dock: words and boxes both answer, and a miss on the dock stays there.
  {
    const probe = await page.evaluate(() => {
      const station = window.graphysxStation;
      const earthAt = [0, 25.16, -96.78]; // The scene's Earth: 100 m away, a little above the horizon.
      const eyeFor = (point) => { const away = point.map((value, axis) => value - earthAt[axis]); return point.map((value, axis) => value + away[axis] * 3.5 / Math.hypot(...away)); };
      const aimed = (point) => station.aim(eyeFor(point), point.map((value, axis) => value - eyeFor(point)[axis]));
      const all = station.dockTargets().filter((target) => target.kind !== "dock");
      const inbox = all.find((target) => target.id === "dock:pile:MCP Inbox");
      const sign = station.dockTargets().find((target) => target.kind === "dock").position;
      const above = eyeFor(sign).map((value, axis) => value + (axis === 1 ? 2.5 : 0));
      return {
        missed: all.filter((target) => target.grips.some((grip) => aimed(grip).mode !== "dock")).map((target) => target.id),
        inbox: inbox.grips.map((grip) => aimed(grip).target), deck: aimed(sign).mode, beside: station.aim(above, earthAt.map((value, axis) => value - above[axis])).mode,
      };
    });
    assert.deepEqual(probe, { missed: [], inbox: ["dock:pile:MCP Inbox", "dock:pile:MCP Inbox"], deck: probe.deck, beside: "earth" });
    assert.notEqual(probe.deck, "earth", "the dock is not a window onto the Earth");
    assert.equal(await page.evaluate(() => window.graphysxStation.openDockItem("dock:pile:MCP Inbox")), true);
    assert.match(await page.evaluate(() => document.getElementById("dock-card").textContent), /tâches déposées sans projet précisé/);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(ART, "station-dock-pile.png") });
    await page.evaluate(() => window.graphysxStation.closeSatellite());
  }
  // 24 Dec, live test: "x3, x3, x3, some orange, some grey, all on top of each other".
  {
    const berths = await page.evaluate(() => window.graphysxStation.dockTargets().filter((target) => target.kind === "convoy").map((target) => target.position));
    assert.equal(berths.length, 6, "five that wait, and the one plugged in");
    assert.equal(await page.evaluate(() => window.graphysxStation.openDockItem("dock:live:demo-render")), true);
    assert.match(await page.evaluate(() => document.getElementById("dock-card").textContent), /Rendu ArtX.*En cours/s);
    for (const [index, a] of berths.entries()) for (const b of berths.slice(index + 1)) assert.ok(Math.hypot(...a.map((value, axis) => value - b[axis])) > 0.2, `tankers apart ${a} ${b}`);
    assert.equal(await page.evaluate(() => window.graphysxStation.openDockItem("dock:convoy:demo-operator")), true);
    assert.match(await page.evaluate(() => document.getElementById("dock-card").textContent), /×3 · Créneau expiré.*Orange : il attend ton geste/s);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(ART, "station-dock-tankers.png") });
    await page.evaluate(() => window.graphysxStation.closeSatellite());
  }
  // V3D-C4: each container of the sas opens its fiche by a pinch along a ray, five times in a row
  // (open, then the same pinch closes it), and its words are Core's.
  {
    const eye = await page.evaluate(() => { window.graphysxStation.focusDockItem(null); return window.graphysxStation.state().eye; });
    const targets = await page.evaluate(() => window.graphysxStation.dockTargets());
    const sasTargets = targets.filter((target) => target.kind === "task");
    assert.equal(sasTargets.length, dockDemo.sas.length);
    for (const target of sasTargets.slice(0, 6)) {
      const direction = target.position.map((value, axis) => value - eye[axis]);
      for (let round = 0; round < 5; round += 1) {
        const picked = await page.evaluate(([origin, ray]) => window.graphysxStation.pinch(origin, ray), [eye, direction]);
        assert.deepEqual(picked, { mode: "dock", target: target.id }, `pinch ${round + 1} on ${target.id}`);
        assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), round % 2 === 0 ? target.id : null);
      }
      await page.evaluate(() => window.graphysxStation.closeSatellite());
    }
    // Inside the bridge, one is close to it; far away only the sign is a target and the numbers hide.
    assert.equal(await page.evaluate(() => window.graphysxStation.state().dock.level), "close");
    await page.evaluate(() => window.graphysxStation.zoom(1 / 8));
    await page.waitForFunction(() => window.graphysxStation.state().dock.level === "glance", null, { timeout: SMOKE_TIMEOUT });
    const far = await page.evaluate(() => window.graphysxStation.dockTargets().find((target) => target.kind === "dock"));
    const farEye = await page.evaluate(() => window.graphysxStation.state().eye);
    const farPick = await page.evaluate(([origin, ray]) => window.graphysxStation.aim(origin, ray), [farEye, far.grips[0].map((value, axis) => value - farEye[axis])]);
    assert.deepEqual(farPick, { mode: "dock", target: "dock", position: farPick.position, size: farPick.size, name: farPick.name });
    // The bridge stands behind UGFrank: aimed at from the front, the machine answers, not the bridge.
    const machine = await page.evaluate(() => window.graphysxStation.modulePosition("ugfrank"));
    assert.equal((await page.evaluate(([origin, ray]) => window.graphysxStation.aim(origin, ray), [farEye, machine.map((value, axis) => value - farEye[axis])])).target, "ugfrank");
  }

  // V3D-C5: the table at the lunar seat. The ribbon is the sas; lift a maquette, dive, come back.
  await page.goto(`${BASE}station.html?at=2026-12-20T23:30:00Z&intro=0&demo=1&iss=0`, { waitUntil: "domcontentloaded", timeout: SMOKE_TIMEOUT });
  await page.waitForFunction(() => window.graphysxStation?.state().dock.status === "available" && window.graphysxStation.state().table.ribbon.length > 0, null, { timeout: SMOKE_TIMEOUT });
  const seat = await page.evaluate(() => window.graphysxStation.state());
  assert.equal(seat.nav.home, true);
  assert.equal(seat.table.visible, true);
  assert.deepEqual(seat.table.models.map((model) => model.id), ["dock", "station", "house", "city"]);
  assert.deepEqual(seat.table.ribbon.map((text) => text.split(" ")[1]), seat.dock.sas.slice(0, 7), "the ribbon is the sas, in Core's order");
  assert.equal(seat.table.dock.waiting, seat.dock.waitingCount);
  const htmlRibbon = await page.evaluate(() => [...document.querySelectorAll("#dock-ribbon button span:last-child")].map((words) => words.textContent));
  assert.deepEqual(htmlRibbon, seat.table.ribbon, "on a screen the ribbon is an HTML list with the same entries");
  // 1 January 2027, live test: "I just move my hands, I've done nothing yet, and hop, the console
  // disappears". A small move of one hand leaves the table there, and it still answers.
  assert.equal(await page.evaluate(() => window.graphysxStation.dragHand("right", [0.15, -0.2, -0.4], [0.15, -0.05, -0.4])), true);
  await settled();
  const nudged = await page.evaluate(() => window.graphysxStation.state());
  assert.ok(Math.hypot(...nudged.eye) > 0.03 && Math.hypot(...nudged.eye) < 0.5, `a small step from the seat ${nudged.eye}`);
  assert.deepEqual([nudged.table.visible, nudged.table.share], [true, 1]);
  assert.equal(await page.evaluate(() => window.graphysxStation.liftModel("dock")), true, "its maquettes still answer");
  await page.evaluate(() => window.graphysxStation.liftModel(null));
  assert.equal(await page.evaluate(() => window.graphysxStation.surface()), true);
  await settled();
  // Same day: "everything takes me to the station, even if I pull the house; if I try to pinch the house,
  // nothing happens". Fingers on a maquette take that one: pinched it rises, pulled it goes there.
  for (const [model, focus] of [["house", "home"], ["dock", "station"]]) {
    const at = await page.evaluate((id) => window.graphysxStation.tableTargets().find((target) => target.id === `table:${id}`).position, model);
    const beside = [at[0] + 0.04, at[1] + 0.05, at[2]];
    assert.equal(await page.evaluate((from) => window.graphysxStation.dragHand("right", from, from, 0.2), beside), true);
    await settled();
    assert.equal(await page.evaluate(() => window.graphysxStation.state().table.lifted), model, `the ${model} rises`);
    await page.evaluate(() => window.graphysxStation.liftModel(null));
    await page.waitForTimeout(600);
    assert.equal(await page.evaluate((from) => window.graphysxStation.dragHand("right", from, [from[0] * 0.7, from[1], from[2] * 0.7], 0.4), beside), true);
    await page.waitForFunction((wanted) => window.graphysxStation.state().nav.focus === wanted && !window.graphysxStation.state().nav.home, focus, { timeout: SMOKE_TIMEOUT });
    await settled();
    if (model === "dock") assert.ok((await page.evaluate(() => window.graphysxStation.state().places)).includes("here:dock"), "the dock, not the fleet");
    assert.equal(await page.evaluate(() => window.graphysxStation.surface()), true);
    await settled();
  }
  // Same day: "the first time, if we start by zooming, the rotation doesn't work". One grab: spread, then turn.
  assert.equal(await page.evaluate(() => window.graphysxStation.dragHand("left", [-0.1, -0.2, -0.4], [-0.1732, -0.2, -0.25], 1.2, [-0.2, -0.2, -0.4]) && window.graphysxStation.dragHand("right", [0.1, -0.2, -0.4], [0.1732, -0.2, -0.55], 1.2, [0.2, -0.2, -0.4])), true);
  await settled();
  const wheeled = await page.evaluate(() => window.graphysxStation.state());
  console.log("spread then turned, from the seat", JSON.stringify([wheeled.nav, wheeled.facing, wheeled.eye]));
  assert.ok(Math.abs(wheeled.facing.yaw) > 0.3, `the same grab turns after it zoomed ${JSON.stringify(wheeled.facing)}`);
  assert.equal(await page.evaluate(() => window.graphysxStation.surface()), true);
  await settled();
  // "Behind everything: that is the principle": whatever the eyes are on becomes the centre, and half a
  // turn puts the eye behind it.
  const earthAt = [0, 25.16, -96.78], moonAt = [-9, -5, -20];
  for (const [subject, at] of [["earth", earthAt], ["station", moonAt]]) {
    assert.equal(await page.evaluate((to) => window.graphysxStation.lookToward(to), subject === "station" ? [-13, -4, -20] : at), true);
    await page.waitForFunction((focus) => window.graphysxStation.state().nav.focus === focus && !window.graphysxStation.state().nav.home, subject, { timeout: SMOKE_TIMEOUT });
    const { nav: chosen } = await page.evaluate(() => window.graphysxStation.state());
    assert.ok(Math.abs(chosen.distance - Math.hypot(...at)) < 0.1, `turning about ${at}: ${chosen.distance}`);
    await page.evaluate(() => window.graphysxStation.turn(Math.PI));
    await page.waitForFunction((to) => { const { eye } = window.graphysxStation.state(); return eye[0] * to[0] + eye[2] * to[2] > to[0] ** 2 + to[2] ** 2; }, at, { timeout: SMOKE_TIMEOUT });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(ART, `station-behind-${subject === "earth" ? "earth" : "moon"}.png`) });
    assert.equal(await page.evaluate(() => window.graphysxStation.back()), true);
    await page.waitForFunction(() => window.graphysxStation.state().nav.home && !window.graphysxStation.state().nav.moving, null, { timeout: SMOKE_TIMEOUT });
  }
  // 24 Dec, live test: from the seat both hands turned about the Earth, 100 m away, whatever the eyes
  // were on. They turn about what is looked at, and choosing it moves nothing.
  const machine = await page.evaluate(() => window.graphysxStation.modulePosition("ugfrank"));
  assert.equal(await page.evaluate((to) => window.graphysxStation.lookToward(to), machine), true);
  await page.waitForFunction(() => window.graphysxStation.state().nav.focus === "station", null, { timeout: SMOKE_TIMEOUT });
  await page.waitForTimeout(300);
  const looking = await page.evaluate(() => window.graphysxStation.state());
  assert.deepEqual([looking.eye, looking.nav.moving, looking.facing.tilt], [[0, 0, 0], false, 0]);
  assert.ok(Math.abs(looking.facing.yaw) < 1e-9, "the view did not turn");
  const span = (state) => Math.hypot(...state.eye.map((value, index) => value - machine[index]));
  assert.ok(Math.abs(looking.nav.distance - span(looking)) < 0.01, `turning about the machine ${JSON.stringify(looking.nav)}`);
  assert.equal(await page.evaluate(() => window.graphysxStation.dragHand("left", [-0.2, -0.2, -0.4], [-0.173, -0.2, -0.3]) && window.graphysxStation.dragHand("right", [0.2, -0.2, -0.4], [0.173, -0.2, -0.5])), true);
  await page.waitForFunction(() => window.graphysxStation.state().holds === 0, null, { timeout: SMOKE_TIMEOUT });
  const round = await page.evaluate(() => window.graphysxStation.state());
  assert.ok(Math.hypot(...round.eye) > 2, `the eye went round it (${round.eye})`); // The pair turned 30 degrees, its spread unchanged.
  assert.ok(Math.abs(span(round) - span(looking)) < 0.01, "at the same distance");
  // "I can't turn it all to end up behind my station": from the seat, grab after grab, the eye gets there.
  let behind = round;
  const bearing = (state) => Math.atan2(state.eye[0] - machine[0], state.eye[2] - machine[2]);
  const gone = () => Math.abs(Math.atan2(Math.sin(bearing(behind) - bearing(looking)), Math.cos(bearing(behind) - bearing(looking))));
  for (let grab = 0; grab < 6 && gone() < 2.7; grab += 1) {
    assert.equal(await page.evaluate(() => window.graphysxStation.dragHand("left", [-0.2, -0.2, -0.4], [-0.173, -0.2, -0.3]) && window.graphysxStation.dragHand("right", [0.2, -0.2, -0.4], [0.173, -0.2, -0.5])), true);
    await page.waitForFunction(() => window.graphysxStation.state().holds === 0, null, { timeout: SMOKE_TIMEOUT });
    behind = await page.evaluate(() => window.graphysxStation.state());
  }
  assert.ok(gone() >= 2.7, `behind the station, ${(gone() * 180 / Math.PI).toFixed(0)} degrees round (${behind.eye})`);
  await page.screenshot({ path: path.join(ART, "station-behind.png") });
  // Pulling both hands in flies ahead, and past the machine rather than up to it.
  assert.equal(await page.evaluate(() => window.graphysxStation.dragHand("left", [-0.2, -0.2, -0.7], [-0.2, -0.2, -0.1]) && window.graphysxStation.dragHand("right", [0.2, -0.2, -0.7], [0.2, -0.2, -0.1])), true);
  await page.waitForFunction(() => window.graphysxStation.state().holds === 0, null, { timeout: SMOKE_TIMEOUT });
  const past = await page.evaluate(() => window.graphysxStation.state());
  const side = (state) => state.eye.reduce((sum, value, index) => sum + (value - machine[index]) * (behind.eye[index] - machine[index]), 0);
  assert.ok(side(behind) > 0 && side(past) < 0, `the eye flew past the machine ${JSON.stringify([behind.eye, machine, past.eye])}`);
  assert.equal(past.facing.yaw, behind.facing.yaw, "without turning");
  assert.equal(await page.evaluate(() => window.graphysxStation.back()), true);
  await page.waitForFunction(() => window.graphysxStation.state().nav.home && !window.graphysxStation.state().nav.moving, null, { timeout: SMOKE_TIMEOUT });
  await page.screenshot({ path: path.join(ART, "station-table.png") });
  // A pinch on the station maquette lifts it; a pinch on a ribbon entry opens that decision's fiche.
  const tableTargets = await page.evaluate(() => window.graphysxStation.tableTargets());
  const seatEye = seat.eye;
  const towards = (target) => target.position.map((value, axis) => value - seatEye[axis]);
  const stationModel = tableTargets.find((target) => target.id === "table:station");
  assert.deepEqual(await page.evaluate(([origin, ray]) => window.graphysxStation.pinch(origin, ray), [seatEye, towards(stationModel)]), { mode: "table", target: "table:station" });
  assert.equal(await page.evaluate(() => window.graphysxStation.state().table.lifted), "station");
  assert.equal(await page.evaluate(() => window.graphysxStation.liftModel(null)), true);
  const firstEntry = tableTargets.find((target) => target.kind === "ribbon");
  assert.equal(firstEntry.id, `dock:task:${seat.dock.sas[0]}`);
  await page.evaluate(([origin, ray]) => window.graphysxStation.pinch(origin, ray), [seatEye, towards(firstEntry)]);
  assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), `ribbon:${firstEntry.id}`);
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), null);
  // Keys: 1 lifts the dock, Enter dives into it; Retour comes back to the table.
  await page.keyboard.press("1");
  assert.equal(await page.evaluate(() => window.graphysxStation.state().table.lifted), "dock");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => { const state = window.graphysxStation.state(); return state.nav.focus === "station" && !state.nav.moving && state.dock.level !== "glance"; }, null, { timeout: SMOKE_TIMEOUT });
  assert.equal(await page.evaluate(() => window.graphysxStation.state().table.visible), false);
  assert.equal(await page.evaluate(() => window.graphysxStation.surface()), true);
  await page.waitForFunction(() => { const state = window.graphysxStation.state(); return state.nav.home && !state.nav.moving; }, null, { timeout: SMOKE_TIMEOUT });
  assert.equal(await page.evaluate(() => window.graphysxStation.state().table.visible), true);
  out.table = await page.evaluate(() => window.graphysxStation.state().table);
  out.dock = await page.evaluate(() => window.graphysxStation.state().dock);

  // V3D-F1: the house on the Earth, made up. Announced on the table, opened close by, a title only on
  // the card of what was pinched, and every object reached by a ray from where the view arrives.
  assert.match(seat.table.house.words, /^Démo · 1 en retard$/);
  assert.equal(seat.house.visible, false, "from the seat, home is only a light");
  await page.keyboard.press("3");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => { const state = window.graphysxStation.state(); return state.nav.focus === "home" && !state.nav.moving && state.house.open === 1; }, null, { timeout: SMOKE_TIMEOUT });
  assert.equal(await page.evaluate(() => window.graphysxStation.state().screen), "house");
  await page.evaluate(() => window.graphysxStation.closeSatellite());
  const houseMissed = await page.evaluate(() => {
    const station = window.graphysxStation, { eye } = station.state();
    return station.houseTargets().filter((target) => station.aim(eye, target.position.map((value, axis) => value - eye[axis])).target !== target.id).map((target) => target.id);
  });
  assert.deepEqual(houseMissed, []);
  assert.doesNotMatch(await page.evaluate(() => document.getElementById("dock-twin").textContent), /Renouveler le permis/, "no title before its card opens");
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(ART, "station-house.png") });
  // 1 January 2027: one help, with the legend of the place the eye is in; « Maison » goes there from anywhere.
  assert.equal(await page.evaluate(() => window.graphysxStation.help()), true);
  await page.waitForTimeout(300);
  const helpOff = await page.evaluate(() => window.graphysxStation.state().screenOff);
  assert.ok(helpOff !== null && helpOff < 10, `the help opens where the eye looks, not where it was the last time: ${helpOff} degrees off`);
  await page.screenshot({ path: path.join(ART, "station-house-help.png") });
  await page.evaluate(() => window.graphysxStation.help());
  // A lantern's title is for the hand that points at it, and for no list.
  const pointed = await page.evaluate(() => {
    const station = window.graphysxStation, { eye } = station.state();
    return station.houseTargets().filter((target) => target.kind === "action").map((target) => station.aim(eye, target.position.map((value, axis) => value - eye[axis])).name);
  });
  assert.equal(pointed[1], "2 · Renouveler le permis (démo)");
  assert.equal(await page.evaluate(() => window.graphysxStation.focusEarth()), true);
  await settled();
  await page.screenshot({ path: path.join(ART, "station-earth-home-side.png") });
  assert.equal(await page.evaluate(() => window.graphysxStation.focusHouse()), true);
  await page.waitForFunction(() => window.graphysxStation.state().house.open === 1 && !window.graphysxStation.state().nav.moving, null, { timeout: SMOKE_TIMEOUT });
  // 1 January 2027, live test: home chosen, a hand passing over the Earth behind it lights nothing.
  const pointedAt = async (x, y) => { await page.mouse.move(x - 4, y); await page.mouse.move(x, y); await page.waitForTimeout(400); return page.evaluate(() => window.graphysxStation.state().lit); };
  assert.deepEqual(await pointedAt(517, 416), ["Lampe du salon"], "what is in the house still lights");
  assert.deepEqual(await pointedAt(250, 330), [], "the Earth stays quiet behind the house");
  await page.evaluate(() => document.querySelector('#house-objects button[data-id="house:action:demo-2"]').click());
  assert.match(await page.evaluate(() => document.getElementById("dock-card").textContent), /Renouveler le permis.*Bientôt · Papiers/s);
  await page.screenshot({ path: path.join(ART, "station-house-card.png") });
  // 1 January 2027, live test: "a way to navigate the hierarchy". From home, up to the top and down again.
  const places = () => page.evaluate(() => window.graphysxStation.state().places);
  const goTo = async (id) => { assert.equal(await page.evaluate((place) => window.graphysxStation.goToPlace(place), id), true, id); await settled(); await page.waitForTimeout(200); return places(); };
  assert.deepEqual(await places(), ["above:system", "above:earth", "here:home"]);
  assert.equal((await goTo("earth"))[1], "here:earth");
  assert.deepEqual(await goTo("system"), ["here:system", "inside:earth", "inside:station"]);
  assert.deepEqual(await goTo("station"), ["above:system", "here:station", "inside:ugbrutal", "inside:ugfrank", "inside:ugalien", "inside:dock"]);
  assert.deepEqual(await goTo("ugalien"), ["above:system", "above:station", "here:ugalien"]);
  assert.equal((await goTo("station"))[1], "here:station");
  assert.deepEqual(await goTo("dock"), ["above:system", "above:station", "here:dock"]);
  assert.equal(await page.evaluate(() => window.graphysxStation.goToPlace("home")), false, "only what the row shows");
  assert.equal(await page.evaluate(() => window.graphysxStation.setHouseState(null)), true, "silence keeps the last reading");
  assert.equal(await page.evaluate(() => window.graphysxStation.setHouseState({ observedAt: "hier" })), false, "a broken reading is refused");
  await page.evaluate(() => window.graphysxStation.surface());
  await page.waitForFunction(() => { const state = window.graphysxStation.state(); return state.nav.home && !state.nav.moving && !state.house.visible; }, null, { timeout: SMOKE_TIMEOUT });

  // NVR-B2: the Core page gets its ISS from the local feed, with no public TLE request.
  const [, tle1, tle2] = ISS_TLE.split("\n");
  const feed = "/api/data-toolbox/live-data/satellites/latest?limit=100";
  await page.route(`${origin}/api/**`, (route) => {
    const url = new URL(route.request().url());
    const data = url.pathname + url.search === feed ? [{ payload: { noradId: "25544", tle1, tle2 } }] : [];
    return route.fulfill({ json: { status: "success", data } });
  });
  // V3D-C3: with ?live=core the dock reads the work cockpit's projection on the same origin.
  const dockAnswer = {
    state: "read", checkedAt: "2026-12-20T23:29:59.000Z", observedAt: new Date().toISOString(),
    counts: { queued: 5, in_progress: 0, review: 13, blocked: 17, done: 154 },
    piles: [{ epic: "Station", count: 3 }, { epic: "", count: 2 }], waitingCount: 1,
    waiting: [{ pipelineId: "1056", title: "Identifier la cible de test manquante", status: "review", epic: "Station", priority: 1, attempts: 1, startedAt: null,
      nextAction: { code: "human_review", actor: "human", attention: true, rank: 1, tone: "review", label: "Human review required · Coding Team receipt present", detail: "Receipt present.", action: "Read the dossier.", reference: "/pipeline?task=1056", lastEvidenceAt: "2026-12-10T12:00:00.000Z" } }],
    archived: 29, running: [], delivered: { count: 154, recent: [] }, heavyWork: null,
    executors: { checkedAt: "2026-12-20T23:29:59.000Z", executors: [{ id: "ugalien-opencode", label: "UGAlien", capacity: 1, enabled: true, acceptNewWork: true }] },
  };
  await page.route(`${origin}/owner/work/data/dock`, (route) => route.fulfill({ json: dockAnswer }));
  // V3D-F1: the house, from the same cockpit; a plan wider than the demo's, one source Core could not read.
  const houseAnswer = {
    state: "read", observedAt: new Date().toISOString(), approximate: true,
    boxes: [{ position: [0, 0, 0], size: [14, 0.1, 6], color: "#445566" }], rooms: [{ id: "piece", label: "Pièce", position: [0, 2, 0] }],
    devices: [{ id: "prise", label: "Prise", kind: "switch", state: "on", reading: "41,3 W", reportedAt: new Date().toISOString(), roomId: "piece", position: [-4, 1, -2] }],
    actions: [{ id: "0001", title: "Titre privé", category: "Courriel", dueAt: "2026-10-01T04:00:00.000Z", recheck: true, source: null }],
    moreActions: false, mailbox: 12, day: null,
  };
  await page.route(`${origin}/owner/work/data/house`, (route) => route.fulfill({ json: houseAnswer }));
  await page.goto(`${BASE}station.html?live=core&at=2026-12-20T23:30:00Z`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.graphysxStation?.state().iss.world);
  await page.waitForFunction(() => window.graphysxStation.state().dock.status === "available", null, { timeout: SMOKE_TIMEOUT });
  const liveDock = await page.evaluate(() => window.graphysxStation.state().dock);
  assert.deepEqual(liveDock.sas, ["1056"], "the sas equals Core's");
  assert.equal(liveDock.waitingCount, 1);
  assert.equal(liveDock.demo, false);
  assert.equal(liveDock.archived, 29);
  // Core saying it could not read is silence: the last reading stays, then turns grey.
  assert.equal(await page.evaluate(() => window.graphysxStation.setDockState({ state: "unavailable", reason: "timeout" })), false);
  assert.equal(await page.evaluate(() => window.graphysxStation.setDockState(null)), true);
  assert.equal(await page.evaluate(() => window.graphysxStation.state().dock.status), "available", "silence keeps the last reading until it expires");
  await page.waitForFunction(() => window.graphysxStation.state().house.status === "available", null, { timeout: SMOKE_TIMEOUT });
  const liveHouse = await page.evaluate(() => ({ house: window.graphysxStation.state().house, table: window.graphysxStation.state().table.house, text: document.getElementById("house-twin").textContent }));
  assert.deepEqual([liveHouse.house.demo, liveHouse.house.mailbox, liveHouse.house.lanterns], [false, 12, ["recheck"]]);
  assert.equal(liveHouse.table.words, "1 action", "an old date is not late");
  assert.match(liveHouse.text, /1 action · 12 à trier · 1 appareil allumé/);
  assert.doesNotMatch(liveHouse.text, /Titre privé/);
  out.liveDock = liveDock;
  out.coreIss = await page.evaluate(() => window.graphysxStation.state().iss);
  assert.equal(out.coreIss.epoch, issNow.epoch);
  assert.equal(out.coreIss.status, "fresh");

  out.state = second;
  assert.deepEqual(outside, [], `no outside requests: ${outside.join(", ")}`);
  assert.deepEqual(errors, [], `no console errors: ${errors.join(" | ")}`);
  writeFileSync(path.join(ART, "station.json"), JSON.stringify(out, null, 2));
  console.log("station smoke OK", JSON.stringify({ frames: second.frames, xr: out.chrome.xr }));
} finally {
  await browser.close();
}
