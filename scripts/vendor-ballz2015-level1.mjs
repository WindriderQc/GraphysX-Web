// Recover the distinct BallZ2015 Level1 master and reuse its three archived
// texture bytes. The earlier track manifest remains published for old clients.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { decodeTvmGeometry } from "./impreza-source.mjs";
import { decodeXmlMaterials } from "./archive-xml-source.mjs";

const root = path.resolve(import.meta.dirname, "..");
const option = name => process.argv.find(argument => argument.startsWith("--" + name + "="))?.slice(name.length + 3);
const archive = option("archive") ?? "C:/Users/Yanik/codes/GraphysX";
const stockroom = option("stockroom") ?? "E:/Media/Datalake/Tech/Repos/GraphysX/StockRoom";
const media = "Archive/bckup/BallZ2015.bckup/Media/";
const check = process.argv.includes("--check");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const local = file => fs.readFile(path.join(root, file));
const old = JSON.parse(await local("public/assets/ports/archive-ballz-tracks.json"));
async function publish(relative, value) {
  const bytes = Buffer.from(JSON.stringify(value));
  if (check) assert.deepEqual(await local(relative), bytes, relative);
  else await fs.writeFile(path.join(root, relative), bytes);
}
const fromMedia = file => fs.readFile(path.join(archive, media, file));
const source = media + "Level1.TVM";
const sourceSha256 = "d7941517ba7bd4dd7203da9fed79b2dd5b0e3e38318f6c7a6944d86d11ee679f";
const file = await fromMedia("Level1.TVM");
assert.equal(sha(file), sourceSha256);
assert.deepEqual(await fs.readFile(path.join(stockroom, "Level1.TVM")), file);
const geometry = decodeTvmGeometry(file, source);
assert.deepEqual([geometry.vertexCount, geometry.triangleCount, geometry.materialCount], [460, 276, 23]);
const records = decodeXmlMaterials(file, geometry);
const textures = [
  ["metal13.jpg", "/assets/textures/metal13.jpg", "fde1492267778575cd8fe79df7b5a0a89b241925ed756babfad306e591678561"],
  ["concrete.png", "/assets/ballz-track-gallery/concrete.png", "929b29ab141462b0d52cc3ec89976e60e734187da61365c4f7c4bc5129e11de5"],
  ["twoway.jpg", "/assets/textures/archive/twoway.jpg", "4998527ace4e853954e77ec5b937024cb2d2e23064fbbde4a039224e978a2b21"],
];
for (const [name, url, hash] of textures) {
  const original = await fromMedia(name);
  assert.equal(sha(original), hash, name);
  assert.deepEqual(await local("public" + url), original, url);
}
const materials = records.map(record => {
  const texture = textures.find(([name]) => record.textureName === name);
  assert.ok(texture, record.name);
  return { name: record.name, color: record.color, textureUrl: texture[1], textureFlipY: false };
});
const id = "level1-ballz2015";
const url = "/assets/ports/archive-ballz-level1-ballz2015.json";
const normalsPresent = geometry.normals.some(normal => Math.abs(normal) > 1e-6);
await publish("public" + url, {
  source, sourceSha256, bounds: geometry.bounds, meshCount: 1, vertexCount: geometry.vertexCount,
  triangleCount: geometry.triangleCount, materialGroupCount: geometry.materialCount,
  provenance: { archiveSource: source, stockroomCopySha256: sourceSha256, rawMaterialRecords: records,
    coordinateSystem: "Native TV3D coordinates; shared loader reflects Z.", sourceNormalsPresent: normalsPresent },
  meshes: [{ name: id, positions: geometry.positions, indices: geometry.indices, uvs: geometry.uvs,
    ...(normalsPresent && { normals: geometry.normals }),
    groups: geometry.groups.map(group => ({start: group.firstFace * 3, count: group.triangleCount * 3, materialIndex: group.materialIndex})),
    materials }],
});

// The alternate names found beside the level are covered by existing visits.
for (const [name, alias] of [["Level.TVM", "Level.Steps.TVM"], ["Level4.TVM", "Level.Slides.TVM"]]) {
  assert.deepEqual(await fromMedia(name), await fs.readFile(path.join(stockroom, alias)));
}
const faceKeys = mesh => Array.from({ length: mesh.indices.length / 3 }, (_, face) =>
  mesh.indices.slice(face * 3, face * 3 + 3)
    .map(index => mesh.positions.slice(index * 3, index * 3 + 3).join(",")).sort().join("|")).sort();
const master = decodeTvmGeometry(await fromMedia("Level3.TVM"), "Level3.TVM");
const aliases = [];
for (const name of ["levelhole1.TVM", "levelhole2.TVM"]) {
  const bytes = await fromMedia(name);
  const alternate = decodeTvmGeometry(bytes, name);
  assert.deepEqual(faceKeys(alternate), faceKeys(master), name);
  aliases.push({ source: media + name, sha256: sha(bytes), matchedMasterFaces: alternate.triangleCount });
}

const record = {
  id, label: "Level 1 · BallZ2015", url, source, sourceSha256, vertices: geometry.vertexCount,
  triangles: geometry.triangleCount, bounds: geometry.bounds, host: null, normalization: null, materialGroups: geometry.materialCount,
};
await publish("public/assets/ports/archive-ballz-tracks-v2.json", {
  ...old, schema: "graphysx.archive-ballz-tracks/v2", ids: [...old.ids, id], models: [...old.models, record],
  textures: [...old.textures, ...textures.filter(([, url]) => !old.textures.some(texture => texture.url === url))
    .map(([name, url, hash]) => ({ url, source: media + name, sha256: hash }))],
  lineage: { level1Copy: sourceSha256, world1GeometryAliases: aliases },
  evidence: {
    ...old.evidence,
    faithful: [...old.evidence.faithful.slice(1),
      "Huit maquettes avec leurs sommets, triangles et matériaux d’origine. Level1.TVM de BallZ2015 contient 23 groupes et trois textures retrouvées."],
  },
});
console.log("Level 1 BallZ2015:", geometry.vertexCount, "vertices,", geometry.triangleCount, "triangles,", geometry.materialCount, "materials. World1 aliases:", aliases.length);
