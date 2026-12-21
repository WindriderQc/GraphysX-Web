// Recheck the source call sites without executing or changing either archive.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

const arg = name => process.argv.find(value => value.startsWith("--" + name + "="))?.slice(name.length + 3);
const project = arg("ballz") ?? "E:/Media/Datalake/Codes/BallZ2015";
const archive = arg("archive") ?? "C:/Users/Yanik/codes/GraphysX";
const sources = [
  ["screen", project, "Scene3D/GamePlayScreen.cpp", "b5233236d809c1d28ff91bd1c8e2256688f5e0c9bfe27155efd231e38c990745"],
  ["scene", project, "GraphysX/Scene.cpp", "ff58807d2650991f72aa2a90625f938c6d23b3d547b6a2b282a910fae61e4c5f"],
  ["mesh", project, "GraphysX/MeshPrimitive.cpp", "9148c4b38d863a8d8d3dfc983f036f176ceef89bd6bd01b43e89980cc022c722"],
  ["actor", project, "GraphysX/Actor.cpp", "893b4b74fbe0ce05f69450090c81ef0c2aaa5e21fd10c1a262fc04dc4eaf5a15"],
  ["factory", project, "GraphysX/ActorFactory.cpp", "d5ff884edca6b04e227c928e7a0619c32f5442e11b5f059fe452fd2953d7d56b"],
  ["enum", project, "GraphysX/GfxEnum.h", "dbfe0fafa39738a0f58bcf5195fad3c94666681f2a6344287e3c330b84da48e7"],
  ["converter", project, "GfxNet/GfxNet.cpp", "62d82b5351f5f1048e355b5fb3b28a49df22199b0a5e4276cd2e9894fa21ba2e"],
  ["world", archive, "Archive/bckup/3DScenes.cpp", "2fb0a6388d1275c4ac545cf38a47e1086ee38bfaf6f656ea98cdea761f68e445"],
];
const texts = {};
for (const [key, root, file, hash] of sources) {
  const bytes = await fs.readFile(path.join(root,file));
  assert.equal(createHash("sha256").update(bytes).digest("hex"),hash,file);
  texts[key] = bytes.toString("latin1");
}
assert.match(texts.screen,/vecLevels\.push_back\(BallZLevel\("[^"]*Suzanne2\.xml", "[^"]*Suzanne2\.ASCII"/);
assert.match(texts.screen,/BuildScene\(GraphysX::Tv::sceneNETtoNative\(currentScene3D\)\)/);
const builder = texts.scene.slice(texts.scene.indexOf("void CLScene::BuildScene("),texts.scene.indexOf("CLScene::BuildASCIIScene("));
assert.match(builder,/case eObjet::PHYSICCUSTOM:\s*\{\s*newMesh = addDynamicMesh\(param\)/);
assert.deepEqual([...builder.matchAll(/newActor\s*=\s*([^;]+);/g)].map(match=>match[1]),["nullptr"]);
assert.match(texts.converter,/p\.geom = \(eGeometry\)e->Geom;/);
assert.match(texts.enum,/TEAPOT, PLANE, NON_PRIMITIVE, CUSTOM_MESH/);
assert.match(texts.mesh,/case eGeometry::CUSTOM_MESH:\s*res = mesh->LoadXFile/);
assert.match(texts.mesh,/case eGeometry::NON_PRIMITIVE:[\s\S]*?return nullptr;/);
assert.match(texts.actor,/tvActor->PlayAnimation\(1\);\s*tvActor->SetAnimationLoop\(true\);/);
assert.match(texts.factory,/^\s*\/\/CreateActor\("Gate",.*Suzanne1\.DoorGate\.x/m);
const worldLines = texts.world.split(/\r?\n/).filter(line=>/World1LevelHole[12]\.TVM/.test(line));
assert.equal(worldLines.length,2);
assert.ok(worldLines.every(line=>line.trim().startsWith("//")));
console.log("Confirmed 8 source files, the Suzanne2 physical-mesh path and version mismatch, the unused actor experiment, and two commented origin-placed World1 holes.");
