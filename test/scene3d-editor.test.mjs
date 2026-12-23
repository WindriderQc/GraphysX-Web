import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { validateStoredSceneDefinition } from "../server/scene-commands.mjs";
import { productAssetManifest } from "../scripts/product-assets.mjs";

const { editorViews, scene3dEditorWorld, scene3dCube } = await importBrowserModule(new URL("../src/scene3d-editor.ts", import.meta.url));

test("Scene3D retains the editor composition without the gameplay offset or 2015 motion", () => {
  const scene = scene3dEditorWorld();
  assert.doesNotThrow(() => validateStoredSceneDefinition(scene));
  assert.deepEqual(editorViews.entry.eye, [-.5, 4, 7]);
  const bodies = scene.entities.filter(e => e.tags?.includes("scene3d-planets"));
  assert.deepEqual(bodies.map(e => [e.label, e.transform.position, e.geometry.radius]), [
    ["Earth", [-10,15,-10], 6], ["Clouds", [-10,15,-10], 6.1],
    ["Moon", [-8,14,-12], 2], ["Mars", [-40,15,-10], 12], ["Venus", [-70,15,-10], 4],
  ]);
  assert.equal(bodies[0].transform.rotationDegrees[2], 23);
  assert.equal(bodies[1].material.texture.id, "earth-clouds-alpha");
  assert.equal(bodies[1].material.opacity, undefined);
  assert.ok(bodies.every(e => !e.behaviors));
  const cube = scene.entities.find(e => e.id === "editor-test-cube");
  assert.equal(cube.physics.mass, 2);
  assert.deepEqual(cube.material.shader, {id:"archive-ppl",lightPosition:[25,10,5],bumpAmount:.025});
  assert.deepEqual(scene3dCube().transform.position, [0,0,0]);
});

test("the editor ships the separate StockRoom checker and EarthHI derivative", async () => {
  const release = await productAssetManifest();
  for (const [name, sha] of Object.entries({
    "damier.jpg": "bc9936ee4c763f6d73b4fcfceff0c0e9d272902c81e5c2f5c7fbca4a5f3c8d03",
    "earth-hi-2048.jpg": "32ffeeb152d0386b3aca08ad877cac774bbcc0eaa14f52cdeb5d40b2c76db479",
  })) {
    const url = "/assets/textures/scene3d/" + name;
    assert.ok(release.files.includes(url));
    const bytes = readFileSync(new URL("../public" + url, import.meta.url));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), sha);
  }
});
