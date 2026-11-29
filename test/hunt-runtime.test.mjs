import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { before, after, test } from "node:test";
import { build } from "vite";
let outDir, AgentWorldRuntime;
before(async () => {
  outDir = mkdtempSync(join(tmpdir(), "graphysx-hunt-"));
  const root = fileURLToPath(new URL("../", import.meta.url));
  await build({ configFile: join(root, "vite.world-service.config.ts"), root, build: { outDir, emptyOutDir: true }, logLevel: "silent" });
  ({ AgentWorldRuntime } = await import(pathToFileURL(join(outDir, "world.js")).href));
});
after(() => {
  if (!outDir) return;
  const target = resolve(outDir), temporary = resolve(tmpdir()), inside = relative(temporary, target);
  assert.ok(inside && !inside.startsWith("..") && !inside.includes(":"));
  rmSync(target, { recursive: true, force: true });
});
function scene() {
  return { schema: "graphysx.agent-world/v2", id: "hunt-runtime-test", label: "Hunt runtime test", environment: { ground: { visible: false }, physics: { gravity: [0, 0, 0] } }, entities: [
    { id: "player", type: "sphere", geometry: { radius: .6 }, transform: { position: [0, 0, 10] }, physics: { mode: "dynamic" }, steering: { force: 0 } },
    { id: "zombie", type: "sphere", geometry: { radius: .3 }, transform: { position: [5, 0, 0] }, physics: { mode: "dynamic" }, steering: { force: 0 }, tags: ["hunt-zombie"] },
  ], rules: { schema: "graphysx.agent-rules/v1", subjectId: "player", hunt: { actors: [{ id: "zombie", role: "zombie", spawn: [5, 0, 0] }], bounds: [-14, 14, -14, 14] } } };
}
test("promoting a live projectile to an authored object removes it from automatic hunt cleanup", () => {
  const world = new AgentWorldRuntime(scene());
  assert.equal(world.spawn({ id: "saved-shot", type: "sphere", ephemeral: true, physics: { mode: "dynamic" }, tags: ["hunt-projectile"] }).ok, true);
  world.step(.1);
  assert.equal(world.updateEntity("saved-shot", { ephemeral: false }).ok, true);
  assert.ok(world.exportDocument().entities.some(e => e.id === "saved-shot"));
  world.step(2);
  assert.equal(world.query({ ids: ["saved-shot"] }).length, 1, "an authored object must survive its former projectile lifetime");
  world.resetRun(); assert.equal(world.query({ ids: ["saved-shot"] }).length, 1);
  world.dispose();
});
test("changing a tracked projectile tag or body mode releases cleanup ownership; host transients are never acquired", () => {
  for (const patch of [{ tags: ["custom-temporary"] }, { physics: { mode: "static" } }]) {
    const world = new AgentWorldRuntime(scene());
    world.spawn({ id: "changed-shot", type: "sphere", ephemeral: true, physics: { mode: "dynamic" }, tags: ["hunt-projectile"] }); world.step(.1);
    assert.equal(world.updateEntity("changed-shot", patch).ok, true); world.step(2); assert.equal(world.query({ ids: ["changed-shot"] }).length, 1); world.dispose();
  }
  const world = new AgentWorldRuntime(scene());
  assert.equal(world.reconcileTransientEntities("hunt-peer", [{ id: "live-agent:hunt-peer", type: "sphere", ephemeral: true, physics: { mode: "dynamic" }, tags: ["hunt-projectile"] }]).ok, true);
  world.step(2); world.resetRun(); assert.equal(world.query({ ids: ["live-agent:hunt-peer"] }).length, 1); world.dispose();
});
test("completion cleanup also preserves a projectile promoted after the winning contact", () => {
  const world = new AgentWorldRuntime(scene());
  world.spawn({ id: "victory-keepsake", type: "sphere", ephemeral: true, physics: { mode: "dynamic" }, tags: ["hunt-projectile"] }); world.step(.1);
  const p = world.query({ ids: ["player"] })[0].position;
  world.updateEntity("player", { transform: { position: p } });
  world.updateEntity("zombie", { transform: { position: [p[0], p[1], p[2] + .95] } }); world.step(1 / 60);
  assert.equal(world.runStatus().phase, "complete", JSON.stringify({ run: world.runStatus(), poses: world.query({ ids: ["player", "zombie"] }).map(e => ({ id: e.id, position: e.position, tags: e.tags })) }));
  assert.equal(world.updateEntity("victory-keepsake", { ephemeral: false }).ok, true); world.step(.1);
  assert.equal(world.query({ ids: ["victory-keepsake"] }).length, 1); world.dispose();
});
