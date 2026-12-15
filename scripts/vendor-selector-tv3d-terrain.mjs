import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { BufferGeometry, Float32BufferAttribute } from "three";

const fixture = new URL("./fixtures/selector-tv3d-terrain.f32le", import.meta.url);
const destination = new URL("../public/assets/ports/impreza/models/garage-tv3d-terrain.json", import.meta.url);
const grid = await readFile(fixture);
const sha256 = createHash("sha256").update(grid).digest("hex");
assert.equal(sha256, "db325b9e5ec960d8385366a67a8b7fa2219d41e3919b4f54a9cfed811771fe83");

const samples = 101;
const step = 256;
const origin = -50;
assert.equal(grid.byteLength, 4 * samples * samples);
const positions = [];
const uvs = [];
const indices = [];
let minY = Infinity;
let maxY = -Infinity;

for (let row = 0; row < samples; row++) {
  for (let column = 0; column < samples; column++) {
    const index = row * samples + column;
    const y = grid.readFloatLE(index * 4);
    assert.ok(Number.isFinite(y));
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    positions.push(origin + column * step, y, -(origin + row * step));
    // CLland::SetTextureScale(10, 10) applies to each landscape chunk.
    uvs.push(column * 10, row * 10);
    if (row + 1 < samples && column + 1 < samples) {
      const north = index + samples;
      // A diagonal from +X to +Z reproduces TV3D GetHeight in both halves of the cell.
      indices.push(index, index + 1, north, index + 1, north + 1, north);
    }
  }
}
const geometry = new BufferGeometry();
geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
geometry.setIndex(indices);
geometry.computeVertexNormals();
const far = origin + step * (samples - 1);
const mesh = {
  sourceBounds: { min: [origin, minY, -far], max: [far, maxY, -origin] },
  origin: "keep",
  provenance: {
    source: "Yanik C++ BCKUP/CubXSolution/Land.cpp",
    heightmap: "Yanik C++ BCKUP/Media/textures n else/Heightmaps/HEIGHT.JPG",
    heightGridSha256: sha256,
    precision: step,
    chunks: [100, 100],
    samples: [samples, samples],
    coordinateMapping: "TV3D +Z to Web -Z. The selector applies its document Y lift.",
  },
  meshes: [{
    name: "Garage Impreza TV3D terrain",
    positions,
    normals: Array.from(geometry.attributes.normal.array, value => Number(value.toFixed(6))),
    uvs,
    indices,
    groups: [{ start: 0, count: indices.length, materialIndex: 0 }],
    materials: [{ name: "Ground.jpg", textureUrl: "/assets/selectors/car/ground.jpg", textureFlipY: false }],
  }],
};
const output = JSON.stringify(mesh) + "\n";
if (process.argv.includes("--check")) {
  assert.equal((await readFile(destination, "utf8")).replace(/\r\n/g, "\n"), output);
} else {
  await writeFile(destination, output);
}
console.log(JSON.stringify({ vertices: positions.length / 3, triangles: indices.length / 3, minY, maxY, sha256 }));
