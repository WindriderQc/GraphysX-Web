import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Quaternion } from "three";
import { decodeCubzActor, sourceHash } from "./cubz-source.mjs";

const option = name => process.argv.find(value => value.startsWith("--" + name + "="))?.split("=").slice(1).join("=");
const archive = path.resolve(option("archive") ?? "../GraphysX");
const stockroom = path.resolve(option("stockroom") ?? path.join(archive, "StockRoom"));
const pins = [
  ["GraphysX_1/Actor.cpp", "893b4b74fbe0ce05f69450090c81ef0c2aaa5e21fd10c1a262fc04dc4eaf5a15"],
  ["GraphysX_1/Scene.cpp", "ff58807d2650991f72aa2a90625f938c6d23b3d547b6a2b282a910fae61e4c5f"],
  ["Scene3D/GamePlayScreen.cpp", "b5233236d809c1d28ff91bd1c8e2256688f5e0c9bfe27155efd231e38c990745"],
];
for (const [source, sha256] of pins) assert.equal(sourceHash(readFileSync(path.join(archive, source))), sha256, source);

const modelName = "CubXScreensaver.tva";
const actor = decodeCubzActor(readFileSync(path.join(stockroom, modelName)), "StockRoom/" + modelName);
assert.equal(actor.sha256, "2aecb7774e672b125cab7c0a175b1e3bc01d69fb4914cb4e2ee8f074e83de18f");
assert.equal(actor.nodes.length, 69);
assert.equal(actor.meshes.length, 44);
assert.equal(actor.ranges.length, 1);
const range = actor.ranges[0];
assert.deepEqual([range.id, range.start, range.end, range.fps], [0, 0, 750, 30]);

const layouts = [
  ["Suzanne1.ASCII", "64ec6746203c61fa37e036e803bff5d25b9b9c2057e47056a81713a51971eb3f"],
  ["Suzanne2.ASCII", "164693e26e1b2786aa2f2e3c506a77ba2a4362b74766945332414a1522212c69"],
].map(([name, sha256]) => {
  const data = readFileSync(path.join(stockroom, name));
  assert.equal(sourceHash(data), sha256, name);
  const anchors = data.toString("latin1").trimEnd().split(/\r?\n/).flatMap((line, row) =>
    Array.from(line).flatMap((tile, column) => tile === "C" ? [[column + .5, 5.5, row + .5]] : []));
  assert.equal(anchors.length, 2, name);
  return { source: "StockRoom/" + name, sha256, anchors };
});

const channels = ["positions", "rotations", "scales"];
const precision = { positionUnits: .001, quaternionDotError: 1e-9, scale: 1e-5 };
const qA = new Quaternion(), qB = new Quaternion(), qKey = new Quaternion();
function interpolationError(key, a, b, alpha, quaternion) {
  if (quaternion) {
    qA.fromArray(a, 1).normalize().slerp(qB.fromArray(b, 1).normalize(), alpha);
    return 1 - Math.min(1, Math.abs(qA.dot(qKey.fromArray(key, 1).normalize())));
  }
  return Math.max(...key.slice(1).map((value, index) => Math.abs(value - a[index+1] - (b[index+1] - a[index+1]) * alpha)));
}

// Keep segment endpoints and every key needed within the declared source error.
// Exporting the unsimplified tracks twice would exceed the ordinary document budget.
function compact(keys, quaternion, limit) {
  if (keys.length < 3) return keys;
  const kept = [];
  const pending = [[0, keys.length - 1]];
  while (pending.length) {
    const [left, right] = pending.pop(), a = keys[left], b = keys[right];
    let largest = limit, split = left;
    for (let i = left + 1; i < right; i += 1) {
      const error = interpolationError(keys[i], a, b, (keys[i][0] - a[0]) / (b[0] - a[0]), quaternion);
      if (error > largest) { largest = error; split = i; }
    }
    if (split === left) kept.push(a);
    else pending.push([split, right], [left, split]);
  }
  return [...kept, keys.at(-1)];
}

const round = value => Math.round(value * 1e8) / 1e8;
const clip = (keys, channel) => {
  const limit = precision[channel === "positions" ? "positionUnits" : channel === "rotations" ? "quaternionDotError" : "scale"];
  return compact(keys, channel === "rotations", limit).map(([frame, x, y, z, w]) =>
    (channel === "rotations" ? [frame / range.fps, x, y, -z, w] : [frame / range.fps, x, y, channel === "positions" ? -z : z]).map(round));
};
const meshes = actor.meshes.map(({ nodeId, positions, normals, uvs, indices }) => ({ nodeId, positions, normals, uvs, indices }));
const nodes = actor.nodes.map(({ id, name, parent, localMatrix }) => ({ id, name, parent, localMatrix }));
const tracks = actor.tracks.map(track => ({
  nodeId: track.nodeId,
  ...Object.fromEntries(channels.filter(channel => track[channel].length).map(channel => [channel, clip(track[channel], channel)])),
}));
const result = {
  schema: "graphysx.scene3d-cubx/v1",
  source: { path: actor.source, sha256: actor.sha256, bytes: actor.bytes, host: pins.map(([path, sha256]) => ({ path, sha256 })) },
  layouts, nativeScale: .03, native: { animation: range.id, fps: range.fps, durationSeconds: (range.end - range.start) / range.fps, speed: 1, loop: true },
  precision, nodes, meshes, tracks,
};
const dest = new URL("../src/content/scene3d-cubx.json", import.meta.url);
const serialized = JSON.stringify(result) + "\n";
if (process.argv.includes("--check")) assert.equal(readFileSync(dest, "utf8").replace(/\r\n/g, "\n"), serialized);
else writeFileSync(dest, serialized);
console.log(JSON.stringify({ anchors: layouts.map(layout => layout.anchors), nodes: nodes.length, meshes: meshes.length, tracks: tracks.length, bytes: Buffer.byteLength(serialized), sha256: actor.sha256 }));
