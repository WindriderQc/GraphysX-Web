import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { validateStoredSceneDefinition } from "../server/scene-commands.mjs";
const { buildHarbor, voyageId, tug } = await importBrowserModule(
  new URL("../src/harbor-scene.ts", import.meta.url),
);
const { GRAPHYSX_AGENT_WORLD_ASSET_CATALOG: assets } = await importBrowserModule(
  new URL("../src/agent-world-asset-catalog.ts", import.meta.url),
);
const source = JSON.parse(readFileSync(new URL("../public/assets/ports/archive-dominus.json", import.meta.url)));
const orders = {
  bay: ["market", "mill", "light"],
  wreck: ["fish", "market", "yard", "mill"],
  convoy: ["yard", "fish", "mill", "market", "light"],
};

test("Dominus dispatch visits each required stop in order and returns to the warehouse", () => {
  for (const [v, order] of Object.entries(orders)) {
    const world = buildHarbor(v);
    validateStoredSceneDefinition(world);
    const { rules, entities } = world;
    assert.equal(rules.subjectId, tug);
    assert.equal(rules.presentation.sourceId, voyageId(v));
    assert.equal(rules.timer.limitSeconds, { bay: 45, wreck: 55, convoy: 60 }[v]);
    assert.deepEqual(
      rules.checkpoints.map((c) => c.triggerId),
      order.map((id) => "dock-" + id),
    );
    assert.equal(rules.finish.triggerId, "dock-home");
    const boat = entities.find((e) => e.id === tug);
    assert.deepEqual(
      boat.transform.position,
      entities.find((e) => e.id === rules.finish.triggerId).transform.position,
    );
    assert.equal(boat.physics.mode, "dynamic");
    for (const gate of [...rules.checkpoints, rules.finish]) {
      assert.ok(gate.centerOnly);
      const zone = entities.find((e) => e.id === gate.triggerId);
      assert.equal(zone.physics.mode, "trigger");
      const [x, , z] = zone.transform.position;
      for (const shore of entities.filter((e) => e.type === "cylinder" && e.physics)) {
        const [a, , b] = shore.transform.position;
        assert.ok(Math.hypot(a - x, b - z) > shore.geometry.radius + boat.geometry.radius + zone.geometry.radius);
      }
    }
  }
});
test("All nine port assets resolve to the existing gallery meshes, including the binary crate shed", () => {
  const world = buildHarbor("convoy"),
    models = world.entities.filter((e) => e.type === "model");
  assert.equal(new Set(models.map((e) => e.asset.id)).size, 9);
  assert.ok(models.some((e) => e.asset.id === "archive-dominus-port-crateshed"));
  for (const e of models) {
    const model = source.models.find((m) => e.tags.includes("dominus-model:" + m.id));
    assert.equal(model.family, "port");
    assert.equal(assets.find((a) => a.id === e.asset.id).url, model.url);
  }
});
test("Night traffic has two independent physical hulls and opposing patrol routes", () => {
  for (const v of Object.keys(orders)) {
    const { entities } = buildHarbor(v);
    const pilots = entities.filter((e) => e.steering?.waypoints);
    assert.equal(pilots.length, v === "convoy" ? 2 : 0);
    for (const p of pilots) {
      const { pathId, index } = p.steering.waypoints;
      const path = entities.find((e) => e.id === pathId).path;
      assert.ok(path.closed);
      assert.equal(p.physics.mode, "dynamic");
      assert.ok(entities.some((e) => e.parentId === p.steering.arrowId));
      assert.equal(path.points[index][2], p.transform.position[2]);
      assert.ok(path.points[index][0] * p.transform.position[0] < 0);
    }
  }
});
