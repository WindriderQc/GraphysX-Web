// Reproduce the Scene3D board mesh from the TV3D CTVMesh::LoadXFile capture.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";

const sha = data => createHash("sha256").update(data).digest("hex");
const read = file => fs.readFile(new URL(file, import.meta.url), "utf8");
const capture = (await read("./fixtures/suzanne2-gate-mesh.csv")).replace(/\r\n/g, "\n");
assert.equal(sha(capture), "e97d791b042e976aef221a621c27b2ef1afe840149cf3c4c2bde62b6bfe333d6");
const rows = capture.trim().split("\n").map(row => row.split(","));
assert.deepEqual(rows.shift(), ["mesh", "296", "188"]);
const vertices = rows.filter(row => row[0] === "v").map(row => row.slice(1).map(Number));
const faces = rows.filter(row => row[0] === "t").map(row => row.slice(1).map(Number));
assert.equal(vertices.length, 296);
assert.equal(faces.length, 188);
assert.ok(vertices.every(v => v.length === 8 && v.every(Number.isFinite)));
assert.ok(faces.every(f => f.length === 4 && f[3] === 0 && f.every(i => Number.isInteger(i) && i >= 0 && i < vertices.length)));

// The board forwards TV3D xyz directly. StockRoom's document viewer uses a
// reflected Z axis instead. Keep the older URLs for previously saved scenes.
const source = JSON.parse(await read("../public/assets/ports/stockroom-boned-gate-native-v1.json"));
assert.equal(source.sourceSha256, "889424c7b8417f0691cade2abbc68e9bc1437f1a058210b497a1371fb94e994a");
const original = source.meshes[0];
const indices = faces.flatMap(face => face.slice(0, 3));
const positions = vertices.flatMap(vertex => vertex.slice(0, 3));
const normals = vertices.flatMap(vertex => vertex.slice(3, 6));
const uvs = vertices.flatMap(vertex => vertex.slice(6));
// Match every corner, including winding, against the independent X decode.
assert.equal(indices.length, original.indices.length);
indices.forEach((index, corner) => {
  const start = original.indices[corner] * 3;
  const [x, y, z] = original.positions.slice(start, start + 3);
  assert.ok(Math.hypot(x - positions[index * 3], y - positions[index * 3 + 1], z + positions[index * 3 + 2]) < 1e-5);
});
assert.equal(new Set(vertices.map(v => v.slice(0, 3).join(","))).size, 96);
const payload = JSON.stringify({
  source: "StockRoom/BonedGate.x", sourceSha256: source.sourceSha256,
  provenance: {
    librarySha256: "6ff85701fda2a3bda6ef7abd8e907368e846e99546847606833f3bcd7df69463",
    captureSha256: sha(capture), loader: "CTVMesh::LoadXFile", coordinates: "Scene3D xyz",
  },
  meshes: [{ name: "GateBlock", positions, normals, uvs, indices, materials: original.materials }],
}) + "\n";
const file = "../public/assets/ports/suzanne2-boned-gate-tv3d-v1.json";
if (process.argv.includes("--check")) assert.equal((await read(file)).replace(/\r\n/g, "\n"), payload);
else await fs.writeFile(new URL(file, import.meta.url), payload);
console.log("Suzanne2: 296 TV3D vertices, 96 positions and all 188 triangles verified against BonedGate.x.");
