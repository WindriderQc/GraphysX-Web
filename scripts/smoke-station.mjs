import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SMOKE_TIMEOUT, applySmokeTimeout, launchSmokeBrowser } from "./smoke-harness.mjs";

// Nestor VR's station page as a desktop browser meets it (lot NVR-C1). Headless Chromium has no
// immersive VR, so this checks what can be checked off the headset: the page runs its own single
// loop, draws the star field, says in French that VR needs the Quest browser, hides the enter
// button, exposes its read-only probe and never asks another origin for anything. Hands, pinches
// and 90 frames per second are accepted in the headset (validation V1), not here.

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

  await page.goto(`${BASE}station.html`, { waitUntil: "domcontentloaded", timeout: SMOKE_TIMEOUT });
  await page.waitForFunction(() => !!window.graphysxStation, null, { timeout: SMOKE_TIMEOUT });
  // The loop runs: frames keep arriving.
  await page.waitForFunction(() => window.graphysxStation.state().frames > 30, null, { timeout: SMOKE_TIMEOUT });
  const first = await page.evaluate(() => window.graphysxStation.state());
  await page.waitForTimeout(500);
  const second = await page.evaluate(() => window.graphysxStation.state());
  assert.ok(second.frames > first.frames, "the frame loop keeps running");
  assert.equal(second.lot, "NVR-C1");
  assert.equal(second.pinches, 0, "no pinch without a headset");
  assert.ok(second.stars.stars > 1000 && second.stars.band > 1000 && second.stars.bright > 50, "star field counts");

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

  out.state = second;
  assert.deepEqual(outside, [], `no outside requests: ${outside.join(", ")}`);
  assert.deepEqual(errors, [], `no console errors: ${errors.join(" | ")}`);
  writeFileSync(path.join(ART, "station.json"), JSON.stringify(out, null, 2));
  console.log("station smoke OK", JSON.stringify({ frames: second.frames, xr: out.chrome.xr }));
} finally {
  await browser.close();
}
