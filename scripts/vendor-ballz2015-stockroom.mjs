import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { parseArchivedXml } from "./archive-xml-source.mjs";

const root = path.resolve(import.meta.dirname, "..");
const option = name => process.argv.find(arg => arg.startsWith("--" + name + "="))?.slice(name.length + 3);
const check = process.argv.includes("--check");
const archive = option("archive");
const stockroom = option("stockroom");
const capture = option("position-text");
const panelCapture = option("stockroom-panel");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const canonical = data => data.replace(/\r\n/g, "\n");
const read = file => fs.readFile(path.join(root, file), "utf8");
const json = async file => JSON.parse(await read(file));
const serialize = data => JSON.stringify(data) + "\n";
const output = "src/content/ballz2015-stockroom.json";
const textUrl = "/assets/ports/ballz2015-position-text-v1.json";
const textFile = "public" + textUrl;
assert.equal(Boolean(archive), Boolean(stockroom), "Supply both archive and StockRoom roots");
assert.ok(check || (archive && stockroom && capture), "Generation requires the original sources and a TV3D capture");

const loader = await json("scripts/fixtures/prototypes/ballz2015-host.json");
const host = await json("server/ballz2015-host.json");
const flight = await json("public/assets/ports/archive-prototypes-v2.json");
const { spline, models } = flight;
const zack = host.reusedTextures.find(texture => texture.id === "zack");
assert.ok(zack, "The StockRoom panel uses the archived Zack bitmap");
const sources = {
  scene: loader.sourceFiles.find(file => file.path === "Suzanne1.xml"),
  airplane: loader.sourceFiles.find(file => file.path === "Airplane/Airplane.x"),
  zack: { path: "Zack.jpg", sha256: zack.sha256 },
  version13: { path: "GraphysX (2016)/GraphysXdef.h", sha256: "9104791e4c252fe6e835b1b4a13d7eebf5f5cb5465f0a8c4934f9d9b2d9a7f9d" },
  legacyEnum: { path: host.archive + "/stdafx.h", sha256: host.sources.find(([file]) => file === "stdafx.h")[1] },
  textCode: loader.sourceFiles.find(file => file.path === host.archive + "/3DScenes.cpp"),
  tv3d: { path: "common/TV3D65.dll", sha256: "6ff85701fda2a3bda6ef7abd8e907368e846e99546847606833f3bcd7df69463" },
};
async function original(location, pin) {
  const bytes = await fs.readFile(path.join(location, pin.path));
  assert.equal(sha(bytes), pin.sha256, pin.path);
  if (pin.bytes !== undefined) assert.equal(bytes.length, pin.bytes, pin.path);
  return bytes;
}
function nativeTypes(source) {
  const match = source.match(/\benum\s+eObjet\s*\{([^}]+)\}/);
  assert.ok(match, "Missing native object enum");
  return match[1].split(",").map(type => type.trim());
}
const positionText = {
  text: "POS: 0, 10, 0", font: "Times New Roman", fontSize: 32, extrusion: .2,
  position: [0, 10, 0], color: "#0000ff",
  fontSha256: "0bf1b21b27b370039b60eca23d532c3fe3fb308750d8f13816db70a6cb666804",
  captureSha256: "7982d8d31b4cdb9b691bfc1b4ef547bccc5eda4bbaf745d9c70d2b6d1e12ad97",
  vertexCount: 5426, triangleCount: 4540, url: textUrl,
};

let objects;
if (archive) {
  const bytes = await original(stockroom, sources.scene);
  await original(stockroom, sources.airplane);
  await original(stockroom, sources.zack);
  await original(archive, sources.tv3d);
  const v13 = nativeTypes((await original(archive, sources.version13)).toString("latin1"));
  const legacy = (await original(archive, sources.legacyEnum)).toString("latin1");
  assert.equal(v13[1], "BILLBOARD");
  assert.equal(v13[6], "XMESH");
  assert.equal(nativeTypes(legacy)[1], "SPHERE");
  assert.equal(nativeTypes(legacy)[6], "CUSTOM");
  assert.match(legacy, /BLUE_RGBA\s+RGBA256\(\s*0\s*,\s*0\s*,\s*255\s*,\s*255\s*\)/);
  const scene = (await original(archive, sources.textCode)).toString("latin1");
  assert.match(scene, /TestText->Create3DText\("POS: 0, 10, 0", "Times New Roman", 32, 0\.2f\);[\s\S]*?TestText->SetColor\(BLUE_RGBA\);[\s\S]*?TestText->SetPosition\(0, 10, 0\);/);
  assert.match(scene, /Find3DObjectWithName\("Airplane"\)[\s\S]*?CLSplineFollow\(Airplane->Mesh, Spline, true\)[\s\S]*?clPlanePATH->SetSpeed\(4\)/);
  objects = parseArchivedXml(bytes.toString("utf8")).objects;
} else objects = (await json(output)).objects;
assert.deepEqual(objects.map(object => [object.name, object.type, object.action]), [
  ["Airplane", 6, "XMESH"], ["Suzanne1.Magician", 1, "BILLBOARD"],
]);
assert.equal(objects[0].pathToMesh.replaceAll("\\", "/").replace(/\/+/g, "/"), "../StockRoom/Airplane/Airplane.x");
assert.equal(objects[1].textureName, "Zack.jpg");
const panel = { anchor: "bottom-center", captureSha256: "8341bcbe82fa28b7fa299891f1c2217a55b1512b4db7cca30574d7e297a1738f" };
if (panelCapture) {
  const csv = canonical(await fs.readFile(panelCapture, "utf8")).trim();
  assert.equal(sha(csv), panel.captureSha256, "The native billboard must retain its bottom-centre pivot");
}

let model;
if (capture) {
  const csv = canonical(await fs.readFile(capture, "utf8")).trim();
  assert.equal(sha(csv), positionText.captureSha256, "The TV3D capture differs from the archived measurement");
  const [header, ...rows] = csv.split("\n");
  const { vertexCount, triangleCount } = positionText;
  assert.equal(header, ["mesh", vertexCount, triangleCount].join(","));
  assert.equal(rows.length, vertexCount + triangleCount);
  const mesh = { name: "PositionText", positions: [], normals: [], indices: [], materials: [{ name: "TV3D Blue", color: [0, 0, 1, 1] }] };
  for (const row of rows.slice(0, vertexCount)) {
    const [type, ...fields] = row.split(",");
    const [x, y, z, nx, ny, nz] = fields.map(Number);
    assert.equal(type, "v");
    assert.equal(fields.length, 8);
    assert.ok([x, y, z, nx, ny, nz].every(Number.isFinite), "Invalid native position or normal");
    mesh.positions.push(x, y, -z);
    mesh.normals.push(nx, ny, -nz);
  }
  for (const row of rows.slice(vertexCount)) {
    const [type, a, b, c] = row.split(",");
    const indices = [a, c, b].map(Number);
    assert.equal(type, "t");
    assert.ok(indices.every(index => Number.isInteger(index) && index >= 0 && index < vertexCount), "Invalid native triangle");
    mesh.indices.push(...indices);
  }
  // GraphysX assets with no fitted bounds are loaded at their authored origin.
  model = serialize({ source: sources.textCode.path + " · CTVMesh::Create3DText", captureSha256: positionText.captureSha256, meshes: [mesh] });
} else model = canonical(await read(textFile));

const document = {
  schema: "graphysx.ballz2015-stockroom/v1", sources, objects, panel,
  flight: {
    asset: { ...models.plane, fitSize: spline.planeFitSize },
    pivotOffset: spline.planeOffset,
    path: { points: spline.points, closed: spline.loop, tension: spline.tension },
    speed: spline.speed, lookAheadNodes: spline.lookAheadNodes, orientToPath: spline.orientToPath,
  },
  positionText: { ...positionText, sha256: sha(model) },
};

if (check) {
  assert.equal(canonical(await read(output)), serialize(document), output);
  assert.equal(canonical(await read(textFile)), model, textFile);
} else {
  await fs.writeFile(path.join(root, output), serialize(document));
  await fs.writeFile(path.join(root, textFile), model);
}
console.log("Verified two StockRoom records, type mappings, the measured Airplane flight and the TV3D position text.");
