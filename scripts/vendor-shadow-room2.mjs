import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { decodeTvmGeometry, sourceSha256, webTvmMesh } from "./impreza-source.mjs";

const argument = name => process.argv.find(value => value.startsWith("--" + name + "="))?.slice(name.length + 3);
const archive = path.resolve(argument("archive") ?? "../GraphysX");
const teapotCsv = argument("teapot");
assert.ok(teapotCsv, "Supply --teapot=<CreateTeapot CSV from probe-archive-host.cs>");
const sources = [
  ["#23 HLSL_Shadow_Mapping/main.cpp", "486611e9c2492dbe1f21faa59269fef686e31f5b2b13e9a5355699e6f8cc75a1"],
  ["common/room2.tvm", "484b5656e91b679786d10a193b29f8162150823080d0b044dd17598906c47e7d"],
  ["common/shaders/meshlight.shade", "85a760338d624d0df66c963405c6fcca83ebed08859826441f92cdbb6024383f"],
  ["common/shaders/meshdeep.shade", "8b8493bb96af0f1e39f54c34578250b4ced7b041927665bfea4df9afca5a2341"],
  ["common/tv3dlogo_d.dds", "2bda6c0ac362a747a88475d3011016bb16934de002d8c705a7c3f16fcab656c7"],
  ["common/tv3dlogo_n.dds", "7143b7b3846c2736e6c845e343beb8d7de8a6b225029f2b1331ca73cc4781275"],
  ["common/TV3D65.dll", "6ff85701fda2a3bda6ef7abd8e907368e846e99546847606833f3bcd7df69463"],
].map(([source, sha256]) => {
  const bytes = readFileSync(path.join(archive, source));
  assert.equal(sourceSha256(bytes), sha256, source);
  return { source, sha256, bytes: bytes.length };
});

const roomFile = sources[1].source;
const rawRoom = decodeTvmGeometry(readFileSync(path.join(archive, roomFile)), roomFile);
assert.equal(rawRoom.groups.length, 1);
const { positions, normals, uvs, indices } = webTvmMesh(rawRoom);
const csv = readFileSync(teapotCsv, "utf8").trim().replace(/\r\n/g, "\n");
const captureSha256 = sourceSha256(Buffer.from(csv));
assert.equal(captureSha256, "440692104f8863e9d8871ec61e19fc05e8d5a5613b7c9079595c72af0964bc74");
const [header, ...lines] = csv.split("\n");
assert.equal(header, "mesh,1178,2256");
const teapot = { positions: [], normals: [], uvs: [], indices: [] };
for (const line of lines) {
  const [kind, ...fields] = line.split(",");
  const values = fields.map(Number);
  assert.ok(values.every(Number.isFinite), "Non-finite teapot geometry");
  if (kind === "v") {
    assert.equal(values.length, 8);
    teapot.positions.push(values[0], values[1], -values[2]);
    teapot.normals.push(values[3], values[4], -values[5]);
    teapot.uvs.push(values[6], values[7]);
  } else {
    assert.equal(kind, "t");
    const [a, b, c] = values;
    assert.ok([a, b, c].every(i => Number.isInteger(i) && i >= 0 && i < 1178));
    teapot.indices.push(a, c, b);
  }
}
assert.equal(teapot.positions.length / 3, 1178);
assert.equal(teapot.indices.length / 3, 2256);
const document = {
  schema: "graphysx.shadow-room2-source/v1",
  sources, teapotCapture: { call: "CTVMesh::CreateTeapot()", captureSha256 },
  native: {
    camera: { position: [0, 20, -20], target: [0, 0, 0], orbitRadius: 50, yawStartDegrees: .01, yawDegreesPerMillisecond: .03 },
    room: { position: [0, -12.5, 0], scale: 2 },
    teapot: { position: [0, 0, 0], scale: 3 },
    light: { position: [0, 15, 0], radius: .25, color: "#ffffff" },
    shadow: { cubeSize: 1024, near: 1, far: 1500, sampleCount: 25, depthBias: .98, texelOffset: .0001, subFactor: 1 / 7 - .001 },
  },
  room: { positions, normals, uvs, indices },
  teapot,
};
const body = JSON.stringify(document) + "\n";
const dest = new URL("../src/content/shadow-room2.json", import.meta.url);
if (process.argv.includes("--check")) assert.equal(readFileSync(dest, "utf8").replace(/\r\n/g, "\n"), body);
else writeFileSync(dest, body);
console.log(JSON.stringify({ room: { vertices: positions.length / 3, triangles: indices.length / 3 }, teapot: { vertices: 1178, triangles: 2256 }, sources: sources.length }));
