import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { Euler, Vector3 } from "three";

const read = file => readFileSync(new URL("../" + file, import.meta.url));
const source = JSON.parse(read("public/assets/ports/archive-ballz18.json"));
const track = source.models.find(model => model.name === "Cube" && model.id === "level-0");
const mesh = JSON.parse(read("public" + track.url)).meshes[0];
const rotation = new Euler(...track.transform.rotationDegrees.map(angle => angle * Math.PI / 180));
const positions = [];
for (let i = 0; i < mesh.positions.length; i += 3) {
  const v = new Vector3().fromArray(mesh.positions, i).multiply(new Vector3(...track.transform.scale));
  positions.push(...v.applyEuler(rotation).add(new Vector3(...track.transform.position)).toArray().map(Math.fround));
}
export const course = { kind: "trimesh", vertices: positions, indices: mesh.indices };
const cases = [
  ["player", "track", -9.81, ...source.source.player.unityStart, 0, 0, 0],
  ["rival", "track", -9.81, ...source.source.rival.unityStart, 0, 0, 0],
  ["drive", "drive", -9.81, -3.84, .6, 0, 0, 0, 0],
  ["glance", "track", 0, -3.84, 1, 0, 3, -4, 0],
  ["soft-glance", "track", 0, -3.84, .79, 0, 3, -1.9, 0],
  ["obstacle", "box", 0, -5.62, 3.54, -6.23, 0, -4, 0],
  ...[[4,1.9],[1.9,4],[4,4],[1.9,1.9]].map(([x,y]) =>
    ["mixed-" + x + "-" + y, "mixed", 0, -3.84 - .1*x, .6 + .1*y, 0, x, -y, 0]),
  ...[1, 1.9, 2, 2.1, 4, 8].flatMap(speed => [
    ["track-" + speed, "track", 0, -3.84, .6 + speed * .1, 0, 0, -speed, 0],
    ["pair-" + speed, "ball", 0, -1 - speed * .1, 0, 0, speed, 0, 0],
  ]),
];
const input = [positions.length / 3 + " " + mesh.indices.length / 3, positions.join(" "), mesh.indices.join(" "),
  ...cases.map(row => row.join(" "))].join("\n") + "\n";
export const digest = createHash("sha256").update(input).digest("hex");
export const trials = cases.map(([name, target, gravity, ...state]) =>
  ({ name, target, gravity, position: state.slice(0, 3), velocity: state.slice(3) }));

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , action, file] = process.argv;
  if (action === "input") writeFileSync(file, input);
  else {
    assert.equal(action, "summarize");
    const rows = readFileSync(file, "utf8").trim().split(/\r?\n/).map(line => line.split(" "));
    assert.equal(rows.length, trials.length * 100);
    const samples = {};
    for (const { name } of trials) {
      const trace = rows.filter(row => row[0] === name).map(row => row.slice(1).map(Number));
      assert.equal(trace.length, 100);
      assert.ok(trace.every((row, i) => row.length === 10 && row[0] === i + 1 && row.every(Number.isFinite)));
      const tick = name === "drive" ? 50 : name === "player" || name === "rival" ? 30 : 7;
      samples[name] = trace[tick - 1];
    }
    console.log(JSON.stringify({ sdk: "4.1.2", inputSha256: digest, samples }, null, 2));
  }
}
