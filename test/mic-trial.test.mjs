import { test } from "node:test";
import assert from "node:assert/strict";
import { importBrowserModule } from "./support/import-browser-module.mjs";

const { above, addFrame, emptyResult, loudness, resultText, verdicts, MIC_SETTINGS } = await importBrowserModule(new URL("../src/station/mic-trial.ts", import.meta.url));

const frames = (fps, seconds = 10, late = 0) => ({ count: fps * seconds, seconds, late, worstMs: 14 });
const good = { ...emptyResult(), granted: true, openMs: 420, echoCancellation: true, quiet: 0.001, speech: 0.05, echo: 0.002, before: frames(90), during: frames(89) };

test("the trial opens the microphone the way AgentX's voice loop does", () => {
  assert.deepEqual(MIC_SETTINGS, { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 });
});

test("loudness and decibels", () => {
  assert.equal(loudness(new Float32Array(0)), 0);
  assert.ok(Math.abs(loudness(new Float32Array([0.5, -0.5, 0.5, -0.5])) - 0.5) < 1e-6);
  assert.equal(above(0.1, 0.01), 20);
  assert.equal(above(null, 0.01), null);
  assert.equal(above(0, 0), 0, "a dead silent microphone stays finite");
});

test("a frame half as long again as the headset's pace is late", () => {
  const counted = { count: 0, seconds: 0, late: 0, worstMs: 0 };
  for (const ms of [11, 11, 17, 30]) addFrame(counted, ms, 90);
  assert.equal(counted.count, 4);
  assert.equal(counted.late, 2);
  assert.equal(counted.worstMs, 30);
});

test("the verdicts tell a good headset from a refused, deaf, echoing or stuttering one", () => {
  const marks = (result) => verdicts(result).map(({ ok }) => ok);
  assert.deepEqual(marks(good), [true, true, true, true]);
  assert.deepEqual(marks({ ...emptyResult(), error: "permission refusée", before: frames(90) }), [false, null, null, null]);
  assert.deepEqual(marks({ ...good, speech: 0.0012 }).slice(0, 2), [true, false], "a voice lost in the room's noise");
  assert.equal(marks({ ...good, echo: 0.04 })[2], false);
  assert.equal(marks({ ...good, during: frames(72) })[3], false);
  assert.match(resultText(good), /^OUI · Micro ouvert en VR en 0,4 s/);
});
