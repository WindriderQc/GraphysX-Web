import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { productAssetManifest } from "../scripts/product-assets.mjs";

const read = file => fs.readFileSync(new URL("../" + file, import.meta.url));
const json = file => JSON.parse(read(file));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const stockroom = json("src/content/stockroom-scenes.json");
const world1 = json("src/content/world1-native-materials.json");
const {stockroomModel, stockroomXml, matchStockroomDocument, bonedGateTrack, STOCKROOM_DOCUMENTS} =
  await importBrowserModule(new URL("../src/stockroom-scenes.ts", import.meta.url));

test("the six original StockRoom and BallZ2015 documents retain their complete XML bytes including commented records", () => {
  assert.deepEqual(stockroom.documents.map(({count}) => count), [18, 1, 2, 3, 4, 8]);
  for (const document of STOCKROOM_DOCUMENTS) {
    const bytes = Buffer.from(document.xmlBase64, "base64");
    assert.equal(bytes.length, document.bytes);
    assert.equal(sha(bytes), document.sha256);
    assert.equal(matchStockroomDocument(stockroomXml(document))?.id, document.id);
    assert.equal(matchStockroomDocument(stockroomXml(document).replace(/\r\n/g, "\n"))?.id, document.id);
    const active = stockroomXml(document).replace(/<!--[\s\S]*?-->/g, "");
    assert.equal([...active.matchAll(/<(?:Obj3D|Object3D)\b/g)].length, document.count);
  }
  assert.equal(matchStockroomDocument("<Scene3D/>"), undefined);
  assert.equal(stockroomModel("..\\\\StockRoom\\\\Airplane\\\\Airplane.x").name, "airplane");
  assert.equal(stockroomModel("..\\StockRoom\\BonedGate.x").name, "boned-gate");
  assert.equal(stockroomModel("..\\BallZ2015\\Media\\Suzanne1.blend.x").name, "suzanne-arena");
  assert.equal(stockroomModel("..\\BallZ2015\\Media\\Suzanne1.RotatorCube.x").name, "suzanne-rotator-cube");
  assert.equal(stockroomModel("http://example.invalid/model.x"), undefined);
});

test("the source model payloads retain native origin, mirrored positions and original face groups", () => {
  for (const model of stockroom.models) {
    const payload = json("public" + model.url);
    const original = json("public/assets/ports/" + payload.provenance.decodedAsset + ".json");
    assert.equal(payload.sourceSha256, model.sha256);
    assert.equal(payload.bounds, undefined, "Fitting the native asset would recenter its authored pivot");
    for (const [i, mesh] of payload.meshes.entries()) {
      const previous = original.meshes[i];
      assert.deepEqual(mesh.positions, previous.positions.map((value, index) => index % 3 === 2 ? -value || 0 : value));
      assert.deepEqual(mesh.groups, previous.groups);
      assert.deepEqual(mesh.materials, previous.materials);
      assert.equal(mesh.indices.length, previous.indices.length);
      for (let j = 0; j < mesh.indices.length; j += 3) assert.deepEqual(mesh.indices.slice(j, j + 3), [previous.indices[j], previous.indices[j + 2], previous.indices[j + 1]]);
    }
  }
});

test("the original BonedGate frame track is editable keyframe vocabulary with the actual 24Hz movement", () => {
  assert.equal(stockroom.gateAnimation.tracks, 9);
  assert.equal(stockroom.gateAnimation.offsets.length, 200);
  assert.deepEqual(stockroom.gateAnimation.offsets.map(row => row[0]), Array.from({length: 200}, (_, i) => i));
  const track = bonedGateTrack([0, 5, -15], [1, 1, 1]);
  assert.equal(track.durationSeconds, 199 / 24);
  assert.equal(track.positions.length, 200);
  assert.deepEqual(track.positions[99], [99 / 24, 0, 5.80685, -15]);
  assert.equal(track.positions.at(-1)[2], 5);
  assert.equal(track.carryContacts, true);
});

test("World1 publishes the native six TVMs, nine material slots and both original terrain textures", async () => {
  assert.equal(world1.models.length, 6);
  assert.equal(world1.models.reduce((sum, model) => sum + model.materials.length, 0), 9);
  const terrain = world1.models.find(model => model.role === "terrain");
  assert.deepEqual(terrain.materials.map(material => material.textureName), ["wood.jpg", "wood.jpg", "Slide3.png", "Slide3.png"]);
  const published = new Set((await productAssetManifest()).files);
  for (const model of world1.models) {
    const payload = json("public" + model.url);
    assert.equal(payload.sourceSha256, model.sha256);
    assert.equal(payload.meshes[0].groups.reduce((sum, group) => sum + group.count, 0), model.triangles * 3);
    assert.ok(published.has(model.url));
    assert.ok(published.has("/assets/worlds/world1-" + model.role + ".json"), "Old authored scene references remain available");
  }
  for (const texture of world1.textures) {
    assert.equal(sha(read("public" + texture.url)), texture.sha256);
    assert.ok(published.has(texture.url));
  }
  for (const model of stockroom.models) assert.ok(published.has(model.url));
});
