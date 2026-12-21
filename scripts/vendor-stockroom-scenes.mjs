import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

const root = path.resolve(import.meta.dirname, "..");
const option = name => process.argv.find(arg => arg.startsWith("--" + name + "="))?.slice(name.length + 3);
const stockroom = option("stockroom") ?? "E:/Media/Datalake/Tech/Repos/GraphysX/StockRoom";
const backup = option("backup") ?? "C:/Users/Yanik/codes/GraphysX/Archive/bckup/BallZ2015.bckup/Media";
const check = process.argv.includes("--check");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const read = relative => fs.readFile(path.join(root, relative));
async function output(relative, value) {
  const json = JSON.stringify(value) + "\n";
  if (check) assert.equal((await read(relative)).toString("utf8").replace(/\r\n/g, "\n"), json, relative);
  else await fs.writeFile(path.join(root, relative), json);
}

const documents = [];
for (const [id, file, label, count, sourceRoot, pin] of [
  ["base-scene", "BaseScene.xml", "BaseScene · 18 blocs superposés", 18],
  ["test1", "test1.xml", "test1 · le cube d’essai", 1],
  ["suzanne1", "Suzanne1.xml", "Suzanne 1 · les objets XML", 2],
  ["suzanne2", "Suzanne2.xml", "Suzanne 2 · BonedGate", 3],
  ["suzanne1-backup", "Suzanne1bkp.xml", "Suzanne 1 · sauvegarde", 4],
  ["suzanne1-v1-0", "Suzanne1.xml", "Suzanne 1 · atelier V1_0", 8, backup, "3e7424e371346b88da44fbbff1506dea2bb3bc18b76bc792ce41c01f4fa5228e"],
]) {
  const bytes = await fs.readFile(path.join(sourceRoot ?? stockroom, file));
  if (pin) assert.equal(sha(bytes), pin, file);
  const text = bytes.toString("utf8");
  const active = text.replace(/<!--[\s\S]*?-->/g, "");
  assert.equal([...active.matchAll(/<(?:Obj3D|Object3D)\b/g)].length, count, file);
  documents.push({ id, file, label, count, sha256: sha(bytes), bytes: bytes.length, xmlBase64: bytes.toString("base64"), ...(sourceRoot === backup ? { root: "backup" } : {}) });
}

const models = [];
const textures = new Set();
const mirror = values => values.map((v, i) => i % 3 === 2 ? -v : v);
for (const [name, sourceName, location, asset, aliases, pin] of [
  ["airplane", "Airplane/Airplane.x", stockroom, "archive-suzanne2-airplane", ["stockroom/airplane/airplane.x", "media/airplane/airplane.x"]],
  ["boned-gate", "BonedGate.x", stockroom, "archive-suzanne2-boned-gate", ["stockroom/bonedgate.x"]],
  ["piston-trigger", "Suzanne1.PistonTrigger.x", backup, "archive-suzanne-piston-trigger", ["stockroom/suzanne1.pistontrigger.x", "media/suzanne1.pistontrigger.x"]],
  ["finish-line", "Suzanne1.FinishLine.x", backup, "archive-suzanne-finish-line", ["stockroom/suzanne1.finishline.x", "media/suzanne1.finishline.x"]],
  ["suzanne-arena", "Suzanne1.blend.x", backup, "archive-suzanne-level", ["media/suzanne1.blend.x"], "6fd678dadd802012e200ec94b2253be2f38976bf16935cfd4ec236f5840774fc"],
  ["suzanne-piston", "Suzanne1.Piston.x", backup, "archive-suzanne-piston", ["media/suzanne1.piston.x"], "d3dfcf1ab31eff2179abc0f3316fcf7887e037350bd807727fdaf9e7f69c7689"],
  ["suzanne-piston-stand", "Suzanne1.PistonStand.x", backup, "archive-suzanne-piston-stand", ["media/suzanne1.pistonstand.x"], "1c8e46648e67fc2b51495f79dcc83d92f06b814ce5128820f35748b94a06ec89"],
  ["suzanne-rotator-cube", "Suzanne1.RotatorCube.x", backup, "archive-suzanne-rotator-cube", ["media/suzanne1.rotatorcube.x"], "e884d18eca7033340b4752eddb778461cee18826c1091018ef011fe4ad6e7bf7"],
]) {
  const bytes = await fs.readFile(path.join(location, sourceName));
  const previousBytes = await read("public/assets/ports/" + asset + ".json");
  const previous = JSON.parse(previousBytes);
  if (name === "airplane") assert.deepEqual(bytes, await fs.readFile(path.join(backup, sourceName)));
  if (pin) assert.equal(sha(bytes), pin, sourceName);
  if (previous.provenance.sourceSha256) assert.equal(sha(bytes), previous.provenance.sourceSha256, sourceName);
  const meshes = previous.meshes.map(mesh => {
    for (const material of mesh.materials ?? []) if (material.textureUrl) textures.add(material.textureUrl);
    const indices = mesh.indices.flatMap((value, i, list) => i % 3 ? [] : [value, list[i + 2], list[i + 1]]);
    return { ...mesh, positions: mirror(mesh.positions), indices, ...(mesh.normals ? { normals: mirror(mesh.normals) } : {}) };
  });
  const url = "/assets/ports/stockroom-" + name + "-native-v1.json";
  // No fitted bounds: these meshes have their original origin and are reflected
  // here, rather than being centered by the legacy mesh loader.
  await output("public" + url, {
    source: sourceName, sourceSha256: sha(bytes),
    provenance: { archiveSource: previous.provenance.archiveSource, decodedAsset: asset, decodedAssetSha256: sha(previousBytes), coordinates: "web-origin", precision: "existing archived DirectX mesh conversion" },
    meshes,
  });
  models.push({
    name, url, sourceName, root: location === stockroom ? "stockroom" : "backup", sha256: sha(bytes),
    aliases, vertices: previous.vertexCount, triangles: previous.triangleCount, bounds: previous.bounds,
  });
}

// A single source frame actually moves: the Armature's native Z coordinate
// becomes TV3D Y through the X file's Root frame matrix.
const gate = await fs.readFile(path.join(stockroom, "BonedGate.x"), "utf8");
assert.match(gate, /AnimTicksPerSecond\s*\{\s*24;/);
assert.match(gate, /Frame Root\s*\{\s*FrameTransformMatrix\s*\{\s*1\.000000,\s*0\.000000,\s*0\.000000,\s*0\.000000,\s*0\.000000,\s*-?0\.000000,\s*1\.000000,\s*0\.000000,\s*0\.000000,\s*1\.000000,\s*0\.000000,\s*0\.000000/);
assert.match(gate, /-2\.500000,-2\.500000,\s*0\.200000,\s*1\.000000/);
const tracks = [];
for (const animation of gate.matchAll(/Animation\s*\{\s*\{(\w+)\}([\s\S]*?)(?=\n  Animation\s*\{|\n\} \/\/ End of AnimationSet)/g)) {
  for (const key of animation[2].matchAll(/AnimationKey\s*\{\s*\/\/\s*(\w+)\s*\n\s*(\d+);\s*(\d+);([\s\S]*?)\n\s*\}/g)) {
    const frames = [...key[4].matchAll(/(\d+);(\d+);([^;]+);;/g)].map(match => {
      const values = match[3].split(",").map(Number);
      assert.equal(values.length, Number(match[2]));
      assert.ok(values.every(Number.isFinite));
      return { tick: Number(match[1]), values };
    });
    assert.equal(frames.length, 200);
    assert.ok(frames.every((frame, i) => frame.tick === i));
    tracks.push({ frame: animation[1], channel: key[1], frames });
  }
}
assert.equal(tracks.length, 9);
const moving = tracks.filter(track => new Set(track.frames.map(frame => JSON.stringify(frame.values))).size > 1);
assert.deepEqual(moving.map(track => [track.frame, track.channel]), [["Armature", "Position"]]);
const positions = moving[0].frames.map(({tick, values: [x, y, z]}) => {
  assert.deepEqual([x, y], [-2.5, -2.5]);
  return [tick, z - .2];
});
const document = {
  schema: "graphysx.stockroom-scenes/v1",
  documents, models, textures: [...textures].sort(),
  gateAnimation: {
    source: "BonedGate.x", sha256: models.find(model => model.name === "boned-gate").sha256,
    clip: "Global", ticksPerSecond: 24, lastTick: 199, tracks: tracks.length,
    motion: "Armature position Z through native Root axis swap to Web Y",
    offsets: positions,
  },
};
await output("src/content/stockroom-scenes.json", document);
console.log(`StockRoom: ${documents.length} documents, ${documents.reduce((sum, d) => sum + d.count, 0)} active objects, ${models.length} original mesh bindings, ${positions.length} animation samples.`);
