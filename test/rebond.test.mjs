import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { validateStoredSceneDefinition } from "../server/scene-commands.mjs";
const { match, buildRebond, tick } = await importBrowserModule(new URL("../src/rebond-scene.ts", import.meta.url));
test("Rebond keeps the source octagon separate from both playable v2 modes", () => {
  const {
    meshes: [mesh],
  } = JSON.parse(
    readFileSync(new URL("../public/assets/ports/archive-unity-arena.json", import.meta.url), "utf8"),
  );
  assert.equal(mesh.indices.length, 92 * 3);
  for (const r of [19.379, 1.444])
    assert.ok(mesh.positions.some((x, i) => i % 3 === 0 && Math.abs(x - r) < 0.001));
  for (const duel of [false, true]) {
    const scene = buildRebond(duel);
    validateStoredSceneDefinition(JSON.parse(JSON.stringify(scene)));
    const get = (id) => scene.entities.find((e) => e.id === id);
    assert.deepEqual(get("rb-court").asset, { id: "archive-unity-arena", fitSize: 40 });
    assert.equal(get("rb-puck").tags.includes("rebond-local"), duel);
    assert.equal(get("rb-pad-0").transform.position[2], 12);
  }
});
const idle = { axis: 0 };
test("A complete solo win stays inside the rim, clears the column, accelerates on strikes and freezes at five", () => {
  const game = match(false);
  let s = game.state(),
    bounces = 0;
  for (let i = 0; i < 240 / tick && !game.finished(); i++) {
    const aim = s.puck.x;
    for (let j = 0; j < 6; j++) {
      game.step([{ axis: 0, aim }, idle]);
      const before = s;
      s = game.state();
      const { x, z, vx, vz } = s.puck;
      assert.ok(Math.hypot(x, z) >= 1.444 + 0.72 - 1e-6);
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * (k + 0.5)) / 4;
        assert.ok(Math.sin(a) * x + Math.cos(a) * z <= 19.379 * Math.cos(Math.PI / 8) - 0.72 + 0.001);
      }
      if (!s.hold && !before.hold && s.hits === before.hits && (vx !== before.puck.vx || vz !== before.puck.vz))
        bounces++;
      if (s.hits > before.hits)
        assert.ok(
          Math.abs(Math.hypot(vx, vz) - Math.min(32, Math.hypot(before.puck.vx, before.puck.vz) + 1.45)) < 1e-6,
        );
    }
  }
  assert.equal(s.score[0], 5);
  assert.ok(bounces > 0 && s.longest > 2);
  game.step([idle, idle]);
  assert.deepEqual(game.state(), s);
});
test("Unattended solo loses and local mode respects edited starts and independent limits", () => {
  const solo = match(false);
  for (let n = 0; n < 120 / tick; n++) solo.step([idle, idle]);
  assert.equal(solo.state().score[1], 5);
  const game = match(true, [
    { x: -4, half: 3 },
    { x: 6, half: 2 },
  ]);
  assert.deepEqual(game.state().pads, [-4, 6]);
  for (let n = 0; n < 120; n++) game.step([{ axis: 1 }, { axis: -1 }]);
  assert.deepEqual(game.state().pads, [9.8, -10.8]);
});
