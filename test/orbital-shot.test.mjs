import test from "node:test";
import assert from "node:assert/strict";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { validateStoredSceneDefinition } from "../server/scene-commands.mjs";
const { buildShot, routes, probeId } = await importBrowserModule(
  new URL("../src/orbital-shot-scene.ts", import.meta.url),
);

test("Fronde stores five self-contained gravity courses with ordered center gates", () => {
  assert.deepEqual(routes, ["moon", "venus", "earth", "mars", "trio"]);
  assert.throws(() => buildShot("constructor"), /Unknown/);
  for (const id of routes) {
    const scene = buildShot(id);
    validateStoredSceneDefinition(JSON.parse(JSON.stringify(scene)));
    const { rules, entities } = scene;
    const byId = (name) => entities.find((e) => e.id === name);
    assert.equal(rules.presentation.sourceId, "voie-lactee-shot-" + id);
    assert.deepEqual(scene.environment.physics.gravity, [0, 0, 0]);
    assert.equal(rules.subjectId, probeId);
    assert.equal(byId(probeId).physics.mass, 1);
    assert.equal(byId(probeId).steering.kickImpulse, 20);
    assert.equal(rules.timer.limitSeconds, 7);
    assert.equal(rules.checkpoints.length, { moon: 0, venus: 1, earth: 1, mars: 2, trio: 2 }[id]);
    let x = byId(probeId).transform.position[0];
    for (const { triggerId, centerOnly } of [...rules.checkpoints, rules.finish]) {
      const gate = byId(triggerId);
      assert.ok(centerOnly && gate.transform.position[0] > x);
      x = gate.transform.position[0];
      assert.equal(gate.physics.mode, "trigger");
      assert.deepEqual(gate.transform.position, byId(triggerId + "-rim").transform.position);
    }
    for (const body of entities.filter((e) => e.tags?.includes("orbital-body"))) {
      assert.equal(body.geometry.radius, { moon: 1, earth: 3, venus: 2, mars: 6 }[body.id]);
      const well = byId(body.id + "-gravity");
      assert.deepEqual(well.transform.position, body.transform.position);
      assert.equal(well.forceField.kind, "attractor");
      assert.deepEqual(well.forceField.affectsTags, [probeId]);
    }
  }
});

test("Earth and cloud shells keep the independent Voie Lactée rates and common tilt", () => {
  for (const id of ["earth", "trio"]) {
    const { entities } = buildShot(id);
    for (const [name, radius, rate, texture] of [
      ["earth", 3, 1.2, "earth-surface"],
      ["clouds", 3.05, 3.6, "earth-clouds-alpha"],
    ]) {
      const e = entities.find((e) => e.id === name);
      assert.equal(e.transform.rotationDegrees[2], 23);
      assert.equal(e.geometry.radius, radius);
      assert.equal(e.material.texture.id, texture);
      assert.ok(Math.abs(e.behaviors[0].speedDegrees - rate) < 1e-7);
    }
  }
});
