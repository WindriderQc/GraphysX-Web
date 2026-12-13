import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const archive = args.find(arg => arg.startsWith("--archive="))?.slice(10) ?? "C:/Users/Yanik/codes/GraphysX";
const stockRoom = args.find(arg => arg.startsWith("--stockroom="))?.slice(12) ?? "E:/Media/Datalake/Tech/StockRoom";
const check = args.includes("--check");
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

async function publish(url, bytes) {
  assert.match(url, /^\/assets\/ports\/(?:archive-xml-dominus-bush-v1\.json|arduino-native\/[\w.-]+)$/);
  const file = path.join(root, "public", url);
  if (check) assert.deepEqual(await readFile(file), bytes, url);
  else await writeFile(file, bytes);
}

async function publishJson(url, value) {
  await publish(url, Buffer.from(JSON.stringify(value, null, 2) + "\n"));
}

const gallery = JSON.parse(await readFile(path.join(root, "src/content/dominus-asset-gallery.json")));
const bush = gallery.assets.find(asset => asset.id === "bush_01");
assert.ok(bush?.payloadUrl);
const bushBytes = await readFile(path.join(archive, bush.source));
assert.equal(digest(bushBytes), bush.sha256.toLowerCase(), bush.source);
const payloadBytes = await readFile(path.join(root, "public", bush.payloadUrl));
assert.equal(digest(payloadBytes), bush.payloadSha256.toLowerCase(), bush.payloadUrl);
const payload = JSON.parse(payloadBytes);
const leaves = gallery.textureRecords.find(record => record.source.endsWith("/bush1.tga"));
assert.ok(leaves);
const leafBytes = await readFile(path.join(archive, leaves.source));
assert.equal(digest(leafBytes), leaves.sourceSha256.toLowerCase(), leaves.source);
assert.equal(digest(await readFile(path.join(root, "public", leaves.url))), leaves.outputSha256.toLowerCase(), leaves.url);
const reflected = values => values.map((value, index) => index % 3 === 2 ? -value : value);
const meshes = payload.meshes.map(mesh => ({
  ...mesh,
  positions: reflected(mesh.positions),
  ...(mesh.normals && { normals: reflected(mesh.normals) }),
  indices: mesh.indices.map((index, i) => i % 3 === 0 ? index : mesh.indices[i % 3 === 1 ? i + 1 : i - 1]),
}));
await publishJson("/assets/ports/archive-xml-dominus-bush-v1.json", {
  source: bush.source,
  sourceSha256: digest(bushBytes),
  meshes,
  meshCount: payload.meshCount,
  vertexCount: payload.vertexCount,
  triangleCount: payload.triangleCount,
  provenance: {
    role: "optional archive substitute for TestWorld's Bushx1",
    textureSource: leaves.source,
    textureSha256: digest(leafBytes),
    textureColorKey: leaves.runtimeColorKey,
    geometry: "Existing Dominus text-X export, reflected Z and reversed winding, original pivot.",
    originalBinding: "c:/media/Nature/bush1.X",
  },
});

const expectedNormals = {
  A: "ca5a1b0ffe8228c2fc33c44e72434ce3bb98da8fcc72b28665a01ac40aab4ce1",
  B: "13527c23cd9b0d0de1f09df349a06e1f54fd77c1489bde4f41df57ada911b91a",
  C: "887833dd2ef8002c3d7ea921f07536aa8051db261f791b324b550dc0a17707fa",
};
const normals = [];
for (const [variant, expectedSha256] of Object.entries(expectedNormals)) {
  const name = `Metal03_${variant}_normal.bmp`;
  const relative = `Texture/Metal/${name}`;
  const bytes = await readFile(path.join(stockRoom, relative));
  assert.equal(digest(bytes), expectedSha256, relative);
  assert.equal(bytes.toString("ascii", 0, 2), "BM", relative);
  const url = "/assets/ports/arduino-native/" + name;
  await publish(url, bytes);
  normals.push({ variant, id: `arduino-metal03-normal-${variant.toLowerCase()}`,
    source: `StockRoom/${relative}`, url, bytes: bytes.length, sha256: expectedSha256 });
}
await publishJson("/assets/ports/arduino-native/metal03-variants-v1.json", {
  schema: "graphysx.arduino-metal03-variants/v1",
  profile: "arduino-level3",
  symbols: "$Mr",
  archivedNormalBinding: "StockRoom/Texture/Metal/Metal03_normal.bmp",
  normals,
});
console.log(`${check ? "Verified" : "Published"} one archived Dominus model conversion and ${normals.length} exact Metal03 variants.`);
