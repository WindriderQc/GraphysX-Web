import { test } from "node:test";
import assert from "node:assert/strict";
import { importBrowserModule } from "./support/import-browser-module.mjs";

const { FrameMeter } = await importBrowserModule(new URL("../src/station/frame-meter.ts", import.meta.url));
const { createStarField, seededRandom } = await importBrowserModule(new URL("../src/station/star-field.ts", import.meta.url));

test("frame meter reports frames per second over its window", () => {
  const meter = new FrameMeter(1000);
  assert.deepEqual(meter.reading(), { fps: null, worstMs: null, frames: 0 });
  for (let index = 0; index <= 90; index += 1) meter.tick(index * (1000 / 90));
  const reading = meter.reading();
  assert.equal(reading.fps, 90);
  assert.equal(reading.frames, 91);
  assert.ok(Math.abs(reading.worstMs - 11.1) < 0.2);
});

test("frame meter shows a dropped frame as its worst gap", () => {
  const meter = new FrameMeter(1000);
  let at = 0;
  for (let index = 0; index < 60; index += 1) { meter.tick(at); at += 1000 / 90; }
  at += 40; // One long frame.
  meter.tick(at);
  assert.ok(meter.reading().worstMs >= 50);
});

test("frame meter forgets old frames and survives a clock restart", () => {
  const meter = new FrameMeter(1000);
  for (let index = 0; index < 200; index += 1) meter.tick(index * 20); // 50 fps for 4 s.
  assert.equal(meter.reading().fps, 50);
  meter.tick(5); // New XR session clock.
  meter.tick(25);
  assert.equal(meter.reading().fps, 50);
  meter.reset();
  assert.equal(meter.reading().frames, 0);
  assert.throws(() => new FrameMeter(0));
});

test("star field is deterministic, on its sphere, and two draw calls", () => {
  const a = seededRandom(7), b = seededRandom(7);
  for (let index = 0; index < 5; index += 1) assert.equal(a(), b());
  const field = createStarField({ radius: 100, stars: 300, bandStars: 200, brightStars: 20, seed: 3 });
  assert.equal(field.group.children.length, 2);
  const [ordinary, bright] = field.group.children;
  assert.equal(ordinary.geometry.getAttribute("position").count, 500);
  assert.equal(bright.geometry.getAttribute("position").count, 20);
  const positions = ordinary.geometry.getAttribute("position");
  for (let index = 0; index < positions.count; index += 37) {
    const length = Math.hypot(positions.getX(index), positions.getY(index), positions.getZ(index));
    assert.ok(Math.abs(length - 100) < 1e-3, `star ${index} sits on the sphere`);
  }
  const again = createStarField({ radius: 100, stars: 300, bandStars: 200, brightStars: 20, seed: 3 });
  assert.equal(again.group.children[0].geometry.getAttribute("position").getX(11), positions.getX(11));
  field.dispose();
  again.dispose();
});
