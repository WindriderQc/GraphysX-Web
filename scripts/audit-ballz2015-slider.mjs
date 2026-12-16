import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

const options = new Map(process.argv.slice(2).map(argument => {
  const match = /^--(archive|historical|dump|trace)=(.+)$/.exec(argument);
  if (!match) throw new Error("Unknown slider audit option " + argument);
  return match.slice(1);
}));
const fixture = JSON.parse(await readFile(new URL("./fixtures/prototypes/ballz2015-slider-newton.json", import.meta.url), "utf8"));
assert.equal(fixture.schema, "graphysx.ballz2015-slider-newton/v1");
assert.equal(fixture.version, 314);
assert.equal(fixture.physicsHz, 120);
assert.equal(fixture.controlHz, 60);
const checked = new Map();
await Promise.all(fixture.sources.map(async ({ root, path: relative, sha256 }) => {
  if (!options.has(root)) return;
  const bytes = await readFile(path.join(options.get(root), relative));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), sha256, relative);
  checked.set(relative, bytes.toString("latin1"));
}));
if (options.has("archive")) {
  const active = checked.get("Archive/bckup/3DScenes.cpp").replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g, "");
  const passive = checked.get("Archive/bckup/BallZ2015.bckup/3DScenes.cpp").replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g, "");
  assert.match(active, /NewtonMaterialSetCollisionCallback\(World,\s*ElevatorPhysID,\s*BallPhysID,[^)]*ElevatorContactProcess\)/);
  assert.doesNotMatch(passive, /NewtonMaterialSetCollisionCallback\([^)]*ElevatorContactProcess\)/);
  for (const scene of [active, passive]) {
    assert.match(scene, /SliderDirection\(0\.0f,\s*2\.0f,\s*3\.0f\)/);
    assert.match(scene, /GetPosition\(\)\.z < 40/);
    assert.match(scene, /case GATE1:\s*break/);
  }
}
if (options.has("historical")) {
  assert.match(checked.get("Deps/Include/Newton/physics/dgBilateralConstraint.cpp"),
    /SetPivotAndPinDir\(const dgVector &pivot, const dgVector &pinDirection\)\s*\{\s*dgAssert \(0\);/);
}
if (options.has("trace")) {
  const trace = JSON.parse(await readFile(options.get("trace"), "utf8"));
  for (const key of ["version", "physicsHz", "controlHz"]) assert.equal(trace[key], fixture[key], key);
  const tolerance = 2e-5;
  for (const record of fixture.cases) {
    const measured = trace.cases.find(scenario => scenario.name === record.name);
    assert.ok(measured, record.name);
    for (const key of ["firstBallContact", "firstFootContact", "firstDrive", "lastDrive", "gateTick"]) {
      assert.equal(measured[key], record[key], record.name + " " + key);
    }
    for (const key of ["minY", "maxZ"]) {
      assert.ok(Math.abs(measured[key] - record[key]) < tolerance, record.name + " " + key);
    }
  }
}
console.log("Verified the two archived slider controllers, pinned Newton inputs and seven measured cases.");
