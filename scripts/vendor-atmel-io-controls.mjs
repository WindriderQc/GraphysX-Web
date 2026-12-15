import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import source from "../src/content/atmel-io-controls-source.json" with { type: "json" };

const root = path.resolve(import.meta.dirname, "..");
const check = process.argv.includes("--check");
const datalake = process.argv.find(arg => arg.startsWith("--datalake="))?.slice("--datalake=".length);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const publicFile = url => path.join(root, "public", url);

if (datalake) {
  const original = name => readFile(path.join(datalake, source.archive, name));
  for (const pin of source.sources) assert.equal(hash(await original(pin.path)), pin.sha256, pin.path);
  const motor = (await original("TV3DMoteur.cpp")).toString("latin1");
  const layout = motor.match(/for\(i\s*=\s*0;\s*i<([0-9]+);i\+\+\)\s*\{\s*pIOButton\[i\]\s*=\s*pScene->CreateBillboard\(ClosedIconTex, \(i\*([0-9]+)\)(-[0-9]+),([0-9]+),([0-9]+),([0-9]+),([0-9]+),/);
  assert.ok(layout, "Missing original Atmel switch layout");
  const { count, spacing, firstX, y, z, width, height } = source.billboard;
  assert.deepEqual(layout.slice(1).map(Number), [count, spacing, firstX, y, z, width, height]);
  const clickBindings = [...motor.matchAll(/pMeshClicked == pIOButton\[([0-7])\]\)\s+return\(IOClickedAction\(\1\)\);/g)].map(match => Number(match[1]));
  assert.deepEqual(clickBindings, Array.from({ length: count }, (_, index) => index));
  for (const pin of [source.closed, source.open]) {
    assert.equal(hash(await original(path.join("Debug", "Media", pin.file))), pin.sha256, pin.file);
  }
}

const { width, height } = source.billboard;
const halfWidth = width / 2, halfHeight = height / 2;
for (const pin of [source.closed, source.open]) {
  assert.equal(hash(await readFile(publicFile(pin.textureUrl))), pin.sha256, pin.textureUrl);
  // Each switch is the same quad, with the source application changing its texture on click.
  const model = {
    source: source.archive + "/TV3DMoteur.cpp · CreateBillboard",
    textureSha256: pin.sha256,
    meshes: [{
      name: pin.file,
      positions: [-halfWidth, -halfHeight, 0, halfWidth, -halfHeight, 0, halfWidth, halfHeight, 0, -halfWidth, halfHeight, 0],
      indices: [0, 1, 2, 0, 2, 3],
      uvs: [0, 0, 1, 0, 1, 1, 0, 1],
      materials: [{ name: pin.file, textureUrl: pin.textureUrl }],
    }],
  };
  const bytes = JSON.stringify(model) + "\n";
  if (check) assert.equal((await readFile(publicFile(pin.modelUrl), "utf8")).replaceAll("\r\n", "\n"), bytes);
  else await writeFile(publicFile(pin.modelUrl), bytes);
}
console.log("Verified the eight Atmel host positions and both original switch textures.");
