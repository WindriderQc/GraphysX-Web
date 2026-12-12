import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { decodeFlightxTvm } from "./flightx-source.mjs";
import { webTvmMesh } from "./impreza-source.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const args = process.argv.slice(2);
const archive = args.find(arg => arg.startsWith("--archive="))?.slice(10);
const source = "AtmelCubx/PisteOvale.tvm";
const fixture = path.join(root, "test/fixtures/piste-ovale.tvm");
const bytes = await fs.readFile(archive ? path.join(archive, source) : fixture);
const decoded = decodeFlightxTvm(bytes, source);
assert.equal(decoded.sha256, "88d83fce3dff562cba9211692020629c08caf4356cb98318bb01de51dca70113");
assert.equal(decoded.materialCount, 1);
assert.deepEqual(decoded.textures, []);

const mesh = webTvmMesh(decoded);
const materials = decoded.surfaces.map(({ color, specular, specularPower, emissive }) => ({
  name: "PisteOvale MGR4", color, specular, specularPower, emissive,
}));
const model = {
  source, sourceSha256: decoded.sha256, meshCount: 1,
  vertexCount: decoded.vertexCount, triangleCount: decoded.triangleCount, materialGroupCount: materials.length,
  provenance: {
    sourceRevision: "f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25",
    materialRecord: decoded.materialRecordVersion,
    materialRecordSha256: decoded.materialRecordSha256,
    sourceBounds: decoded.bounds,
    textures: decoded.textures,
    rewoundTriangles: mesh.rewoundTriangles,
  },
  meshes: [{ name: "PisteOvale", ...mesh, materials }],
};
const output = path.join(root, "public/assets/vehicles/archive-piste-ovale-native.json");
const payload = Buffer.from(JSON.stringify(model));
if (args.includes("--check")) {
  assert.deepEqual(await fs.readFile(fixture), bytes);
  assert.deepEqual(await fs.readFile(output), payload);
} else {
  if (archive) await fs.writeFile(fixture, bytes);
  await fs.writeFile(output, payload);
}
console.log(`PASS Piste Ovale: ${decoded.vertexCount} vertices, ${decoded.triangleCount} triangles, one untextured source material`);
