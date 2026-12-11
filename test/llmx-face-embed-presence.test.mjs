import assert from "node:assert/strict";
import test from "node:test";
import { importBrowserModule } from "./support/import-browser-module.mjs";

const { embedFaceDrivers, IDLE_PRESENCE, newToolPulses, readEmbedPresence } =
  await importBrowserModule(new URL("../src/llmx-face-embed-presence.ts", import.meta.url));

test("host presence is read defensively and merges partial updates", () => {
  assert.deepEqual(readEmbedPresence(null), IDLE_PRESENCE);
  const listening = readEmbedPresence({ phase: "listening", level: 0.04, extra: "ignored" });
  assert.deepEqual(listening, { phase: "listening", level: 0.04, brightness: 0, tokenRate: 0, toolPulses: 0 });
  const merged = readEmbedPresence({ tokenRate: 9999, level: -1 }, listening);
  assert.equal(merged.phase, "listening", "an update without a phase keeps the previous one");
  assert.equal(merged.tokenRate, 500, "values are clamped");
  assert.equal(merged.level, 0);
  assert.equal(readEmbedPresence({ phase: "dancing" }, listening).phase, "listening", "unknown phases are refused");
});

test("speech drives the mouth with the Forge's gain, and only while audible", () => {
  const speaking = embedFaceDrivers(readEmbedPresence({ phase: "speaking", level: 0.05, brightness: 0.1 }), 1);
  assert.equal(speaking.speak, 0.4);
  assert.ok(speaking.surprise > 0 && speaking.surprise < 0.5);
  assert.equal(speaking.curiosity, 0);
  assert.ok(Math.abs(speaking.speakTone - 0.4) < 1e-9);
  assert.equal(speaking.think, 0, "a speaking face is not thinking");
  const silent = embedFaceDrivers(readEmbedPresence({ phase: "speaking", level: 0 }), 1);
  assert.equal(silent.speak, 0);
  assert.equal(silent.surprise, 0);
  assert.equal(silent.think, 0, "a pause between words remains the same reply");
  assert.ok(silent.warmth > 0, "the speaking expression survives a quiet syllable gap");
  assert.equal("gazeX" in speaking, false, "the embed owns the gaze");
});

test("waiting stays patient, generation scales with tokens, and interruption regains attention", () => {
  const waiting = embedFaceDrivers(readEmbedPresence({ phase: "waiting" }), 1);
  const slow = embedFaceDrivers(readEmbedPresence({ phase: "generating", tokenRate: 0 }), 1);
  const fast = embedFaceDrivers(readEmbedPresence({ phase: "generating", tokenRate: 60 }), 1);
  assert.equal(waiting.think, 0, "a host queue does not imply active work");
  assert.equal(slow.think, 0.55);
  assert.equal(fast.think, 1);
  const interrupted = embedFaceDrivers(readEmbedPresence({ phase: "interrupted" }), 1);
  assert.equal(interrupted.attention, 1, "an interruption returns an attentive pose");
  assert.equal(interrupted.speak, 0);
  assert.equal(interrupted.curiosity, 0);
  assert.equal(interrupted.surprise, 0);
  assert.ok(embedFaceDrivers(readEmbedPresence({ phase: "error" }), 1).warmth < 0);
});

test("the listening brow responds to the microphone and settles between phrases", () => {
  const listening = level => embedFaceDrivers(readEmbedPresence({ phase: "listening", level }), 1);
  const quiet = listening(0);
  assert.deepEqual(listening(0.005), quiet, "room noise leaves the attentive resting pose alone");
  const soft = listening(0.02), conversational = listening(0.04), loud = listening(0.1);
  for (const key of ["attention", "curiosity"]) {
    assert.ok(quiet[key] < soft[key] && soft[key] < conversational[key] && conversational[key] < loud[key], key);
    assert.equal(loud[key], 1);
  }
  assert.deepEqual(listening(1), loud);
  for (const pose of [quiet, soft, conversational, loud]) {
    assert.equal(pose.speak, 0);
    assert.equal(pose.surprise, 0, "surprise would open Nestor's jaw while the visitor speaks");
  }
  assert.deepEqual(listening(0), quiet);
});

test("a host-busy sleep signal keeps the eyes open without pretending to work", () => {
  const asleep = embedFaceDrivers(readEmbedPresence({ phase: "sleeping", level: 0.2 }), 0.5);
  assert.deepEqual(asleep, { build: 0.5, speak: 0, think: 0, attention: 0.25, warmth: 0, curiosity: 0, surprise: 0, blink: 0 });
});

test("each new tool pulse is one spark, capped per frame", () => {
  const first = readEmbedPresence({ toolPulses: 2 });
  assert.equal(newToolPulses(IDLE_PRESENCE, first), 2);
  assert.equal(newToolPulses(first, first), 0);
  assert.equal(newToolPulses(first, readEmbedPresence({ toolPulses: 40 })), 3);
});
