import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CONTENT_COLLECTIONS, sceneCollection, gameCollection } from "../src/content-collections.ts";
import { buildNativeIntro, buildArchiveCuisine, CUISINE_PROVENANCE, NATIVE_INTRO_PROVENANCE } from "../src/archive-revival-scenes.ts";
import { productAssetManifest } from "../scripts/product-assets.mjs";

test("unknown prototypes cannot silently graduate into curated creations", () => {
  assert.equal(sceneCollection("glow-garden"), "creations");
  assert.equal(sceneCollection("archive-cuisine"), "archive");
  assert.equal(sceneCollection("archive-cubz-menu"), "archive");
  assert.equal(sceneCollection("archive-cubz-tracks"), "lab");
  assert.equal(sceneCollection("physics-sketchbook"), "lab");
  assert.equal(sceneCollection("future-experiment"), "lab");
  assert.equal(gameCollection("ballsy-slime"), "creations");
  assert.equal(gameCollection("archive-level3-v2"), "archive");
  assert.equal(gameCollection("first-course"), "lab");
  assert.equal(new Set(CONTENT_COLLECTIONS.map((entry) => entry.id)).size, CONTENT_COLLECTIONS.length);
});

test("native C# intro uses source cylinder dimensions and both distinct placement/mass families", () => {
  const scene = buildNativeIntro();
  const cylinders = scene.entities.filter((entity) => entity.type === "cylinder");
  assert.equal(cylinders.length, 20);
  for (let index = 0; index < 10; index++) {
    const copper = cylinders.find((entity) => entity.id === `intro-cylinder-0-${index}`);
    const small = cylinders.find((entity) => entity.id === `intro-cylinder-1-${index}`);
    assert.deepEqual(copper.transform.position, [10, 0.5 + index, 10]);
    assert.deepEqual(small.transform.position, [5, 0.5 + index * 0.75, 7.5]);
    assert.equal(copper.geometry.radius, 0.5); assert.equal(copper.geometry.height, 0.25);
    assert.equal(small.geometry.radius, 0.2); assert.equal(small.geometry.height, 0.5);
    assert.equal(copper.physics.mass, 0.1); assert.equal(small.physics.mass, 0.05);
  }
  assert.ok(cylinders.every(entity => entity.geometry.radialSegments === 8));
  assert.equal(cylinders.filter(entity => entity.material.texture?.id === "arduino-coke").length, 10);
  assert.equal(scene.environment.sky, "skyx");
  const floor = scene.entities.find(entity => entity.id === "intro-floor");
  assert.deepEqual(floor.transform.position, [20, -1, 20]);
  assert.equal(floor.geometry.height, 2);
  assert.equal(NATIVE_INTRO_PROVENANCE.revision, "e113a1a0b016f7b52e90fca1dfba9f91d8a0e01d");
});

test("the source triangle strip keeps its corner pivot, winding, and shader colors", () => {
  const sprite = buildNativeIntro().entities.find(entity => entity.id === "intro-sprite");
  assert.deepEqual(sprite.transform, { position: [20, 2, 20], rotationDegrees: [0, 0, 30] });
  assert.deepEqual(sprite.mesh.positions, [0, 0, 0, 0, 3.25, 0, 5.5, 0, 0, 5.5, 3.25, 0]);
  assert.deepEqual(sprite.mesh.indices, [0, 1, 2, 2, 1, 3]);
  const { width, height, rgba } = sprite.material.texture.pixels;
  const color = (x, y) => rgba.slice((x + y * width) * 4, (x + y * width + 1) * 4);
  assert.deepEqual(color(0, 0), [44, 255, 255, 255]);
  assert.deepEqual(color(width - 1, height - 1), color(0, 0));
  assert.deepEqual(color(width - 1, 0), [255, 109, 74, 255]);
  assert.deepEqual(color(0, height - 1), color(width - 1, 0));
  assert.deepEqual(sprite.material.normalTexture.repeat, [2, 2]);
});

test("Cuisine retains its complete conversion and ships Blender's original reference photo", async () => {
  const asset = JSON.parse(readFileSync(new URL("../public/assets/ports/archive-cuisine.json", import.meta.url)));
  assert.equal(asset.meshes.length, 76);
  assert.equal(asset.provenance.sha256, CUISINE_PROVENANCE.sourceSha256);
  assert.ok(asset.bounds.size[2] > 9 && asset.bounds.size[2] < 10, "centimetres were converted to metres");
  for (const mesh of asset.meshes) {
    assert.ok(mesh.name && mesh.positions.length);
    assert.equal(mesh.normals.length, mesh.positions.length);
    assert.ok(mesh.positions.every(Number.isFinite));
    assert.equal(mesh.indices.length % 3, 0);
    assert.ok(mesh.indices.every((index) => Number.isInteger(index) && index >= 0 && index < mesh.positions.length / 3));
    assert.ok(mesh.materials.length > 0);
  }
  assert.equal(buildArchiveCuisine().entities.find((entity) => entity.type === "model").asset.id, "archive-cuisine");
  const reference = JSON.parse(readFileSync(new URL("../scripts/fixtures/prototypes/cuisine-reference.json", import.meta.url)));
  assert.deepEqual(reference.backgroundImages.map(image => [image.binding, image.packed]), [["BGpic.ima", false]]);
  const photo = readFileSync(new URL("../public" + reference.image.url, import.meta.url));
  assert.equal(photo.length, reference.image.bytes);
  assert.equal(createHash("sha256").update(photo).digest("hex"), reference.image.sha256);
  assert.ok((await productAssetManifest()).files.includes(reference.image.url));
});
