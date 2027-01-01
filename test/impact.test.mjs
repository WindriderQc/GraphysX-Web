import test from "node:test";
import assert from "node:assert/strict";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { validateStoredSceneDefinition } from "../server/scene-commands.mjs";

const { buildImpact, impactScore, PLAYER } = await importBrowserModule(
  new URL("../src/impact-scene.ts", import.meta.url),
);
const { buildNativeIntro } = await importBrowserModule(
  new URL("../src/archive-revival-scenes.ts", import.meta.url),
);

test("Impact keeps the two ArduinoGUI families and leaves the historical screen alone", () => {
  const original = buildNativeIntro();
  for (const [id, seconds, tiles, rails] of [
    ["towers", 60, 1, 0],
    ["banks", 60, 1, 2],
    ["bridge", 75, 3, 0],
  ]) {
    const scene = buildImpact(id);
    validateStoredSceneDefinition(scene);
    assert.equal(scene.rules.presentation.sourceId, "archive-impact-" + id);
    assert.equal(scene.rules.timer.limitSeconds, seconds);
    assert.equal(scene.rules.subjects.length, 21);
    assert.equal(scene.rules.subjectId, PLAYER);
    assert.equal(scene.rules.finish.centerOnly, true);
    const targets = scene.entities.filter((e) => e.tags?.includes("impact-target"));
    assert.equal(targets.length, 20);
    for (const t of targets) {
      const source = original.entities.find((e) => e.id === t.id);
      assert.deepEqual(t.geometry, source.geometry);
      assert.equal(t.geometry.radialSegments, 8);
      if (source.physics.mass === 0.05) assert.equal(t.material.texture.id, "arduino-coke");
      assert.equal(t.physics.mass, source.physics.mass);
      assert.ok(scene.rules.subjects.some((s) => s.id === t.id));
      assert.equal(t.interactions, undefined);
      if (id === "towers") assert.deepEqual(t.transform, source.transform);
    }
    const floors = scene.entities.filter((e) => e.tags?.includes("impact-floor"));
    assert.equal(floors.length, tiles);
    assert.ok(floors.every((e) => e.material.texture.id === "classic-alien01"));
    assert.equal(scene.entities.filter((e) => e.id.startsWith("rail")).length, rails);
  }
  assert.deepEqual(buildNativeIntro(), original);
  assert.equal(original.rules, undefined);
});

test("Impact orders falls within a frame and gives the player fall priority on a tie", () => {
  const row = (subjectId, elapsedSeconds, phase = "complete", desynced = false) => ({
    subjectId,
    run: { phase, elapsedSeconds, desynced },
  });
  const falls = [row("a", 7), row("b", 4), row("c", 6)];
  const score = (...args) => impactScore([row(PLAYER, ...args), ...falls], 2, 60);
  assert.deepEqual(score(7), { result: "won", elapsed: 6, count: 2, remaining: 54, clean: true });
  assert.equal(score(6).result, "fell");
  assert.equal(score(5).count, 1);
  assert.equal(score(7, "running", true).clean, false);
  const expired = [row(PLAYER, 60, "expired"), row("a", 60)];
  assert.equal(impactScore(expired, 1, 60).result, "won");
  assert.equal(impactScore(expired, 2, 60).result, "timeout");
});
