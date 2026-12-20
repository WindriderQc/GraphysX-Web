// Verify two font families and derive only the pivot correction for the shipped meshes.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decodeTvmGeometry } from "./impreza-source.mjs";

const root = process.argv.find(arg => arg.startsWith("--archive="))?.slice(10);
assert.ok(root, "Pass --archive=path/to/GraphysX");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const directory = "Yanik C++ BCKUP/Media/Alphabet";
const other = "Archive/bckup/BallZ2015.bckup/Media/Alphabet";
const glyphs = {};
const alternate = readdirSync(join(root, other));
for (const file of readdirSync(join(root, directory)).sort()) {
  const key = file[0].toLowerCase();
  assert.match(file, /^[a-z0-9]\.tvm$/i);
  const source = directory + "/" + file, bytes = readFileSync(join(root, source));
  assert.equal(sha(bytes), sha(readFileSync(join(root, other, alternate.find(name => name.toLowerCase() === file.toLowerCase())))));
  const original = decodeTvmGeometry(bytes, source);
  const payload = JSON.parse(readFileSync("public/assets/ports/archive-glyph-" + key + ".json"));
  const mesh = payload.meshes[0];
  assert.deepEqual(original.indices, mesh.indices);
  assert.equal(original.positions.length, mesh.positions.length);
  const pivot = [0,1,2].map(axis => {
    const values = original.positions.filter((_, i) => i % 3 === axis);
    return (Math.min(...values) + Math.max(...values)) / 2;
  });
  // The older decoded payload centers X/Z and rounds its coordinates. The loader
  // subtracts the full bounding center, including Y, before the host rotation.
  const offset = pivot.map((p, axis) => p - (payload.bounds.min[axis] + payload.bounds.max[axis]) / 2);
  const error = Math.max(...original.positions.map((p,i) => Math.abs(p - mesh.positions[i] - offset[i%3])));
  assert.ok(error < .002, source + ": pivot mismatch " + error);
  glyphs[key] = { source, sha256: sha(bytes), pivot, width: payload.bounds.size[0], span: Math.max(...payload.bounds.size) };
}
assert.equal(Object.keys(glyphs).length,36);
const file = "src/content/cubx-font.json";
const json = JSON.stringify(glyphs,null,2) + "\n";
if (process.argv.includes("--check")) assert.equal(readFileSync(file,"utf8").replaceAll("\r\n","\n"),json);
else writeFileSync(file,json);
console.log("Verified 36 CubX glyphs against both native copies and the shipped model buffers.");
