import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { decodeTvmGeometry, webTvmMesh } from "./impreza-source.mjs";

const root = path.resolve(import.meta.dirname, "..");
const check = process.argv.includes("--check");
const read = name => fs.readFile(path.join(root, name));
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const tvm = await read("test/fixtures/scene3d-finish.tvm");
const geometry = decodeTvmGeometry(tvm, "Scene3D Finish TVM");
assert.equal(geometry.sha256, "7786d4a9a1c7849303a6137960ec02004938549ac04c629f39874feedc2f5c91");
assert.equal(geometry.vertexCount, 1580);
assert.equal(geometry.triangleCount, 1244);
assert.equal(geometry.materialCount, 1);

const audio = [
  { filename: "intro.mp3", bytes: 293407, sha256: "e8cf28eb990dd21fd2e792ffb7cc7c5f07540f89af778357040dedff503c3189", loop: false },
  { filename: "Piano.mp3", bytes: 3546282, sha256: "f40b805c068b7c30e833800893f0148c064973f05c76076ce1e72afb1e5f3d1a", loop: true },
];
const planetMaps = JSON.parse(await read("scripts/fixtures/prototypes/scene3d-planet-maps.json"));
for (const map of planetMaps.maps) {
  assert.equal(hash(await read("public" + map.source)), map.originalSha256);
  assert.equal(hash(await read("public" + map.url)), map.sha256);
  assert.deepEqual(map.size, [2048, 1024]);
}
const stockroom = process.argv.find(arg => arg.startsWith("--stockroom="))?.slice(12);
const checkerboard = await read("public/assets/textures/classic/Checkerboard.png");
const checkerboardSha256 = "1657f7ba153147740ba4f5e470162aee30498de256586368d29d910323babbc3";
assert.equal(hash(checkerboard), checkerboardSha256);
if (stockroom) assert.ok(checkerboard.equals(await fs.readFile(path.join(stockroom, "Checkerboard.png"))));
for (const file of audio) {
  const bytes = await read("public/assets/audio/scene3d/" + file.filename);
  assert.equal(bytes.length, file.bytes);
  assert.equal(hash(bytes), file.sha256);
  if (stockroom) assert.ok(bytes.equals(await fs.readFile(path.join(stockroom, "Sounds", file.filename))), file.filename);
}

const output = "public/assets/ports/scene3d-finish.json";
const body = webTvmMesh(geometry);
const model = {
  vertexCount: geometry.vertexCount, triangleCount: geometry.triangleCount,
  provenance: {
    revision: "f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25",
    source: "Scene3D/GamePlayScreen.cpp and GraphysX_1/Scene.h",
    sdk: "TV3D 6.5.20091111.1",
    sdkSha256: "6ff85701fda2a3bda6ef7abd8e907368e846e99546847606833f3bcd7df69463",
    parameters: { text: "Finish", font: "Arial", points: 42, extrusion: .2 },
    tvmSha256: geometry.sha256, nativeBounds: geometry.bounds,
    colors: "RGBA_BLUE from the Scene3D callsite, applied here to the exported glyph mesh.",
    boardTexture: { source: "StockRoom/Checkerboard.png", sha256: checkerboardSha256 },
    backdropMaps: planetMaps,
    soundtrack: audio.map(file => ({ ...file, source: "StockRoom/Sounds/" + file.filename })),
  },
  meshes: [{ ...body, name: "Finish", materials: [{ name: "RGBA_BLUE", color: [0, 0, 1, 1], specularPower: 0 }] }],
};
const bytes = Buffer.from(JSON.stringify(model));
if (check) assert.ok(bytes.equals(await read(output)), "Regenerate " + output);
else await fs.writeFile(path.join(root, output), bytes);
console.log("PASS native Scene3D Finish glyphs and two exact StockRoom audio assets");
