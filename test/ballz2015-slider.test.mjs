import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { validateStoredSceneDefinition } from "../server/scene-commands.mjs";
import { importBrowserModule } from "./support/import-browser-module.mjs";

test("BallZ2015 Rapier contacts and cutoffs satisfy the archived Newton measurements", () => {
  execFileSync(process.execPath, ["--stack-trace-limit=0", "scripts/probe-ballz2015-slider-rapier.mjs"], { stdio: "pipe" });
});

test("the Studio document preserves the BallZ2015 slider and per-body gravity", async () => {
  const { ballz2015HostEntities } = await importBrowserModule(new URL("../src/ballz2015-host-scene.ts", import.meta.url));
  const { ballz2015LiftJoint, ballz2015LiftTrial } = await importBrowserModule(new URL("../src/ballz2015-slider.ts", import.meta.url));
  const sliderIds = [ballz2015LiftJoint.bodyA, ballz2015LiftJoint.bodyB];
  const scene = {
    schema: "graphysx.agent-world/v2", id: "slider-bench", label: "Slider bench",
    entities: [...ballz2015HostEntities().filter(entity => sliderIds.includes(entity.id)), ballz2015LiftTrial(true).ball],
    joints: [ballz2015LiftJoint],
  };
  validateStoredSceneDefinition(JSON.parse(JSON.stringify(scene)));

  const badAxis = structuredClone(scene);
  badAxis.joints[0].axis = [0, 0, 0];
  assert.throws(() => validateStoredSceneDefinition(badAxis), /axis cannot be zero/);

  const badGravity = structuredClone(scene);
  badGravity.entities.find(entity => entity.id === ballz2015LiftJoint.bodyA).physics.gravityScale = -1;
  assert.throws(() => validateStoredSceneDefinition(badGravity), /gravityScale/);
});
