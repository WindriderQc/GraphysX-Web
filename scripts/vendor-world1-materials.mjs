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
const geometries = new Map();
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
  geometries.set(object.role, payload.meshes[0]);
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

// Level3 is the complete textured export of the five individually exported
// pieces. Match unordered triangles by their exact Float32 coordinates.
const master = geometries.get("terrain");
const faceKey = (mesh, face) => mesh.indices.slice(3 * face, 3 * face + 3)
  .map(vertex => mesh.positions.slice(3 * vertex, 3 * vertex + 3).join(",")).sort().join("|");
const masterFaces = new Map();
for (let face = 0; face < master.indices.length / 3; face++) {
  const key = faceKey(master, face);
  assert.ok(!masterFaces.has(key), "Duplicate triangle in Level3");
  masterFaces.set(key, face);
}
const used = new Set();
const parts = [];
for (const model of models.filter(model => model.role !== "terrain")) {
  const component = geometries.get(model.role);
  const sourceFaces = [];
  for (let face = 0; face < component.indices.length / 3; face++) {
    const index = masterFaces.get(faceKey(component, face));
    assert.ok(index !== undefined && !used.has(index), model.source + " is a disjoint subset of Level3");
    used.add(index);
    sourceFaces.push(index);
  }
  sourceFaces.sort((a, b) => a - b);
  const positions = [], uvs = [], indices = [], groups = [], materials = [];
  const vertexMap = new Map();
  const sourceMaterials = [];
  for (const face of sourceFaces) {
    const slot = master.groups.find(group => 3 * face >= group.start && 3 * face < group.start + group.count).materialIndex;
    if (!sourceMaterials.includes(slot)) {
      sourceMaterials.push(slot);
      materials.push(master.materials[slot]);
      groups.push({ start: indices.length, count: 0, materialIndex: materials.length - 1 });
    }
    const group = groups[groups.length - 1];
    assert.equal(sourceMaterials[group.materialIndex], slot, "Source material slots are contiguous");
    group.count += 3;
    for (const vertex of master.indices.slice(face * 3, face * 3 + 3)) {
      if (!vertexMap.has(vertex)) {
        vertexMap.set(vertex, positions.length / 3);
        positions.push(...master.positions.slice(vertex * 3, vertex * 3 + 3));
        uvs.push(...master.uvs.slice(vertex * 2, vertex * 2 + 2));
      }
      indices.push(vertexMap.get(vertex));
    }
  }
  const url = "/assets/worlds/world1-" + model.role + "-assembly-v1.json";
  await output("public" + url, json({
    source: model.source,
    sourceSha256: model.sha256,
    bounds: model.bounds,
    provenance: { master: "Level3.TVM", masterSha256: models[0].sha256, sourceFaces, sourceMaterials },
    meshes: [{ name: model.source, positions, uvs, indices, groups, materials }],
  }));
  const part = { role: model.role, source: model.source, url, sha256: model.sha256, bounds: model.bounds,
    nativeFitSize: model.nativeFitSize, triangles: sourceFaces.length, sourceFaces, sourceMaterials };
  if (model.role.startsWith("hole-")) {
    // Four outer corners and 32 top vertices of the opening, on each plate.
    const rim = [];
    for (let i = 0; i < component.positions.length; i += 3) {
      const p = component.positions.slice(i, i + 3);
      if (p[1] >= model.bounds.max[1] - .0001 && p[0] > model.bounds.min[0] + .2
        && p[0] < model.bounds.max[0] - .2 && p[2] > model.bounds.min[2] + .2 && p[2] < model.bounds.max[2] - .2) rim.push(p);
    }
    assert.equal(rim.length, 32, model.source + " opening");
    const center = [0, 1, 2].map(axis => rim.reduce((sum, p) => sum + p[axis], 0) / rim.length);
    const size = [0, 1, 2].map(axis => Math.max(...rim.map(p => p[axis])) - Math.min(...rim.map(p => p[axis])));
    part.opening = { center, size, bottom: model.bounds.min[1], rim };
  }
  parts.push(part);
}
assert.equal(used.size, masterFaces.size);
const elevator = parts.find(part => part.role === "elevator");
const lowerPlate = parts.find(part => part.role === "hole-2");
const core = geometries.get("core");
// The long core beam ends under an elevated deck. Record the near edge of
// that deck in the width of the elevator, to make the Web ride dockable.
const dockVertices = [];
for (let i = 0; i < core.positions.length; i += 3) {
  const p = core.positions.slice(i, i + 3);
  if (p[0] >= elevator.bounds.min[0] && p[0] <= elevator.bounds.max[0]
    && p[2] > lowerPlate.bounds.max[2] && p[1] > elevator.bounds.max[1]) dockVertices.push(p);
}
dockVertices.sort((a, b) => a[2] - b[2] || b[1] - a[1]);
assert.ok(dockVertices.length);
const dock = dockVertices[0];
await output("src/content/world1-assembly.json", json({
  schema: "graphysx.world1-assembly/v1", masterSha256: models[0].sha256,
  masterTriangles: masterFaces.size, parts, dock,
}));
console.log(`World1: ${models.length} original models, ${models.reduce((sum,m)=>sum+m.materials.length,0)} material slots and ${textures.length} original textures verified.`);
console.log(`World1: ${used.size} unique master triangles partitioned into ${parts.length} independently textured pieces and two measured openings.`);
