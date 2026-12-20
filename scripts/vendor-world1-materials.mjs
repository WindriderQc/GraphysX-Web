import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { decodeTvmGeometry } from "./impreza-source.mjs";
import { decodeXmlMaterials } from "./archive-xml-source.mjs";

const root = path.resolve(import.meta.dirname, "..");
const option = name => process.argv.find(arg => arg.startsWith("--" + name + "="))?.slice(name.length + 3);
const stockroom = option("stockroom") ?? "E:/Media/Datalake/Tech/Repos/GraphysX/StockRoom";
const backup = option("backup") ?? "C:/Users/Yanik/codes/GraphysX/Archive/bckup/BallZ2015.bckup/Media";
const check = process.argv.includes("--check");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const read = relative => fs.readFile(path.join(root, relative));
async function output(relative, bytes) {
  const destination = path.join(root, relative);
  if (check) {
    const actual = await fs.readFile(destination);
    if (relative.endsWith(".json")) assert.equal(actual.toString("utf8").replace(/\r\n/g, "\n"), bytes.toString("utf8"), relative);
    else assert.deepEqual(actual, bytes, relative);
  } else {
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.writeFile(destination, bytes);
  }
}
const json = value => Buffer.from(JSON.stringify(value) + "\n");
const textures = [];
for (const name of ["wood.jpg", "Slide3.png"]) {
  const bytes = await fs.readFile(path.join(stockroom, name));
  assert.deepEqual(bytes, await fs.readFile(path.join(backup, name)), name + " backup copy");
  const url = "/assets/worlds/world1-materials/" + name;
  textures.push({ name, url, sha256: sha(bytes), bytes: bytes.length });
  await output("public" + url, bytes);
}

const previous = JSON.parse(await read("src/content/world1-level.json"));
const models = [];
for (const object of previous.objects) {
  const bytes = await fs.readFile(path.join(stockroom, object.source));
  assert.deepEqual(bytes, await fs.readFile(path.join(backup, object.source)), object.source + " backup copy");
  const native = decodeTvmGeometry(bytes, object.source);
  assert.equal(native.positions.length, object.positions.length);
  assert.deepEqual(native.indices, object.indices, object.source + " triangle order");
  assert.ok(native.positions.every((value, i) => Math.abs(value - object.positions[i]) < .001), object.source);
  assert.ok(native.uvs.every((value, i) => Math.abs(value - (i % 2 ? 1 - object.uvs[i] : object.uvs[i])) < .001), object.source + " prior rounded UVs");
  const records = decodeXmlMaterials(bytes, native);
  const materials = records.map(record => {
    const texture = textures.find(candidate => candidate.name.toLowerCase() === record.textureName.toLowerCase());
    return {
      name: record.name, color: record.color,
      ...(texture ? { textureName: record.textureName, textureUrl: texture.url, textureFlipY: false } : {}),
    };
  });
  const url = "/assets/worlds/world1-" + object.role + "-v2.json";
  const payload = {
    source: object.source,
    sourceSha256: native.sha256,
    provenance: { archiveSource: "StockRoom/" + object.source, materialRecordSha256: native.materialRecordSha256, rawMaterials: records },
    bounds: native.bounds,
    meshes: [{
      name: object.source, positions: native.positions, uvs: native.uvs, indices: native.indices,
      groups: native.groups.map(group => ({ start: group.firstFace * 3, count: group.triangleCount * 3, materialIndex: group.materialIndex })),
      materials,
    }],
  };
  await output("public" + url, json(payload));
  models.push({
    role: object.role, url, source: object.source, sha256: native.sha256,
    bounds: native.bounds, nativeFitSize: Math.max(...native.bounds.size),
    triangles: native.triangleCount, vertices: native.vertexCount, materials: records,
    materialRecordSha256: native.materialRecordSha256, usableUvs: native.uvs.some(n => Math.abs(n) > 1e-6),
  });
}
await output("src/content/world1-native-materials.json", json({
  schema: "graphysx.world1-materials/v1",
  models, textures,
  presentation: "All source TVM triangle groups, Float32 positions and UVs; original wood and Slide3 pictures. Normals generated because source normal buffers are unusable. Other texture tokens retained; source UV buffers are zero.",
}));
console.log(`World1: ${models.length} original models, ${models.reduce((sum,m)=>sum+m.materials.length,0)} material slots and ${textures.length} original textures verified.`);
