import assert from "node:assert/strict";
import { it } from "node:test";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { huntSteering, huntContacts, huntShotHit, huntCounts } from "../src/agent-world-hunt.ts";
import { buildZombieKiller, huntMap, bestRescue } from "../src/zombiekiller-scene.ts";
import { assertRulesDefinition } from "../server/scene-document.mjs";
import { validateStoredSceneDefinition, applyCommands } from "../server/scene-commands.mjs";
import { findHostOnlyEntityIdInWorld } from "../server/host-entity-id-policy.mjs";

const actor = (id, role, position) => ({ id, position, heading: 0, tags: ["hunt-" + role] });
const rules = { actors: [{ id: "human", role: "human", spawn: [1, 0, 0] }, { id: "zombie", role: "zombie", spawn: [0, 0, 0] }], bounds: [-14, 14, -14, 14] };
it("zombies steer toward the nearest live human or player; dead actors neither steer nor attract", () => {
  const actors = [actor("human", "human", [2, 0, 0]), actor("zombie", "zombie", [0, 0, 0])];
  assert.equal(huntSteering(rules, actors, [0, 0, -10], 0, -1).inputs[1].headingDegrees, 90);
  actors[0].tags.push("hunt-defeated");
  const result = huntSteering(rules, actors, [0, 0, -10], 0, -1);
  assert.equal(result.inputs.length, 1); assert.equal(result.inputs[0].headingDegrees, 0);
});
it("wandering is seeded and advances once per simulation turn, with inward steering near walls", () => {
  const actors = [actor("human", "human", [0, 0, 0])];
  const first = huntSteering(rules, actors, [0, 0, 0], 1, 2);
  assert.deepEqual(first, huntSteering(rules, actors, [0, 0, 0], 1, 2));
  actors[0].heading = first.inputs[0].headingDegrees;
  assert.equal(huntSteering(rules, actors, [0, 0, 0], 1.01, first.turn).inputs[0].headingDegrees, actors[0].heading);
  actors[0].position = [13.8, 0, 0]; assert.equal(huntSteering(rules, actors, [0, 0, 0], 1.01, first.turn).inputs[0].headingDegrees, -90);
});
it("infection observes its grace interval and cannot cascade through newly infected actors in one slice", () => {
  const actors = [actor("zombie", "zombie", [0, 0, 0]), actor("human", "human", [.8, 0, 0]), actor("other", "human", [1.6, 0, 0])];
  assert.deepEqual(huntContacts(rules, actors, [10, 0, 0], 2.99).infected, []);
  assert.deepEqual(huntContacts(rules, actors, [10, 0, 0], 3).infected, ["human"]);
});
it("squashing excludes humans, requires height contact, and prevents that zombie from infecting", () => {
  const actors = [actor("zombie", "zombie", [0, 0, 0]), actor("human", "human", [.5, 0, 0])];
  assert.deepEqual(huntContacts(rules, actors, [0, 0, 0], 4), { defeated: ["zombie"], infected: [] });
  assert.deepEqual(huntContacts(rules, actors, [0, 5, 0], 4).defeated, []);
});
it("a swept shot finds a crossing between samples and rejects misses and targets behind it", () => {
  assert.ok(Math.abs(huntShotHit([-10, 0, 0], [10, 0, 0], [0, 0, 0], 1) - .45) < 1e-12);
  assert.equal(huntShotHit([-10, 2, 0], [10, 2, 0], [0, 0, 0], 1), null);
  assert.equal(huntShotHit([1.1, 0, 0], [10, 0, 0], [0, 0, 0], 1), null);
});
it("role and defeat counts rebuild from persisted tags rather than a lossy event cursor", () => {
  const actors = [actor("human", "zombie", [0, 0, 0]), actor("zombie", "zombie", [0, 0, 0])]; actors[1].tags.push("hunt-defeated");
  assert.deepEqual(huntCounts(JSON.parse(JSON.stringify(actors)), rules), { humans: 0, zombies: 1, defeated: 1, total: 2 });
});
const manifest = JSON.parse(await readFile(new URL("../public/assets/ports/archive-zombiekiller-v2.json", import.meta.url), "utf8"));
const document = () => buildZombieKiller(manifest);
it("new hunts rotate every 21 human updates while authored intervals still win", () => {
  const hunt = document().rules.hunt;
  const turns = config => [20, 21, 40, 41, 42].map(frame => huntSteering(config, [], [0, 0, 0], frame / 60, -1).turn);
  assert.deepEqual(turns(hunt), [0, 1, 1, 1, 2]);
  assert.deepEqual(turns({ ...hunt, wanderSeconds: 1 / 3 }), [1, 1, 2, 2, 2]);
});
it("the revived arena is an ordinary valid stored document and keeps hunt rules after authoring", () => {
  const scene = document(); validateStoredSceneDefinition(scene);
  assert.equal(scene.entities.filter(entity => entity.billboardCycle === "tv3d-fire").length, 24);
  const next = applyCommands(scene, [{ op: "update", id: "zk-crypt-a", patch: { transform: { position: [0, 1, 0] } } }]);
  assert.deepEqual(next.definition.rules, scene.rules);
  assert.throws(() => applyCommands(scene, [{ op: "remove", id: "zk-zombie-0" }]), /hunt actor.*unknown|unknown entity/i);
});
it("hunt input refuses unknown, duplicate, reserved, nonfinite and unbounded actor references", () => {
  const scene = document(), ids = new Set(scene.entities.map(e => e.id));
  for (const mutate of [
    h => { h.actors[0].id = "missing"; }, h => { h.actors[1].id = h.actors[0].id; },
    h => { h.actors[0].spawn[0] = NaN; }, h => { h.bounds = [14, -14, -14, 14]; },
    h => { h.actors[0].spawn[0] = 1e300; }, h => { h.bounds = [-1e300, 1e300, -14, 14]; },
    h => { h.wanderSeconds = 0; }, h => { h.infectionRadius = Infinity; }, h => { h.actors = Array(129).fill(h.actors[0]); },
    h => { h.unknown = true; }, h => { h.projectileTag = {}; },
  ]) { const r = structuredClone(scene.rules); mutate(r.hunt); assert.throws(() => assertRulesDefinition(r, ids)); }
  for (const position of [[1e300, 0, 0], [0, Infinity, 0], [0, 1], "bad"]) {
    const r = structuredClone(scene.rules); r.spawn.position = position; assert.throws(() => assertRulesDefinition(r, ids));
  }
  const reserved = document(); reserved.rules.hunt.actors[0].id = "live-agent:user";
  assert.deepEqual(findHostOnlyEntityIdInWorld(reserved), { id: "live-agent:user", prefix: "live-agent:", path: "rules.hunt.actors[0].id" });
});
it("provenance distinguishes empty native Zombie stubs from the earlier web reconstruction", () => {
  assert.equal(manifest.sourceFiles.filter(s => /Zombie\.cpp$/.test(s.path)).every(s => s.bytes === 124), true);
  assert.match(manifest.adapted.composition, /No standalone native zombie arena/);
  assert.equal(manifest.flame.frames.length, 50);
  assert.equal(manifest.flame.fps, 15);
  assert.match(manifest.adapted.fire, /facing billboard/);
});
it("the published manifest reproduces from pinned provenance and media on either Git line ending", () => {
  assert.match(execFileSync(process.execPath, ["scripts/vendor-zombiekiller.mjs", "--check"], { cwd: new URL("..", import.meta.url), encoding: "utf8" }), /PASS ZombieKiller provenance/);
});

it("two optional Unity hunts keep the classic arena and fit every spawn inside the mesh", async () => {
  assert.equal(huntMap("constructor"),"classic");
  assert.deepEqual(buildZombieKiller(manifest,"classic"),document());
  assert.ok(!document().entities.some(e=>e.id==="zk-octagon"));
  const mesh=JSON.parse(await readFile(new URL("../public/assets/ports/archive-unity-arena.json",import.meta.url),"utf8"));
  const floor=mesh.meshes[0].positions.filter((_,i)=>i%3===1).find(y=>y>-.8 && y<-.7);
  for (const [map,humans,zombies,grace] of [["breach",10,6,8],["siege",14,12,4]]) {
    const scene=buildZombieKiller(manifest,map), hunt=scene.rules.hunt;
    validateStoredSceneDefinition(scene);
    assert.equal(scene.id,"archive-zombiekiller-"+map);
    const arena=scene.entities.find(e=>e.id==="zk-octagon");
    assert.equal(arena.physics.collider,"trimesh");
    assert.equal(arena.asset.fitSize,mesh.bounds.size[0]);
    assert.ok(Math.abs(arena.transform.position[1]+floor-(mesh.bounds.min[1]+mesh.bounds.max[1])/2-.16)<1e-6);
    assert.equal(hunt.actors.filter(a=>a.role==="human").length,humans);
    assert.equal(hunt.actors.filter(a=>a.role==="zombie").length,zombies);
    assert.equal(hunt.infectionGraceSeconds,grace);
    assert.equal(scene.entities.filter(e=>e.id.startsWith("zk-rim-")).length,8);
    const positions=[scene.rules.spawn.position,...hunt.actors.map(a=>a.spawn)];
    for(const [i,[x,,z]] of positions.entries()) {
      assert.ok(Math.hypot(x,z)>2.4 && Math.hypot(x,z)<17);
      assert.ok(positions.slice(i+1).every(([u,,v])=>Math.hypot(u-x,v-z)>1.25));
    }
  }
});

it("rescues rank survivors before time and reject impossible stored results", () => {
  const best={saved:9,seconds:15};
  for(const score of [{saved:8,seconds:3},{saved:9,seconds:16},{saved:11,seconds:4},
    {saved:9,seconds:NaN},{saved:-1,seconds:5},{saved:9,seconds:0}]) {
    assert.deepEqual(bestRescue("breach",best,score),best);
  }
  assert.equal(bestRescue("breach",best,{saved:10,seconds:25}).saved,10);
  assert.equal(bestRescue("breach",best,{saved:9,seconds:8}).seconds,8);
});
