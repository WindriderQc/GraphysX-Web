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
  ["body", project, "GraphysX/PhysGeom.cpp", "a1e6c480ce8f127b4267caaa9a88bbbbe4a4cbb78024d960899cd58483751207"],
  ["dynamic", project, "GraphysX/DynamicMesh.cpp", "db80f7ee72f08b34e862470476c61cb0ec0b408327c6efe49801fd4d46f5eae1"],
  ["xml", project, "StockRoom/Suzanne2.xml", "70140ab60681df7281f9f23a65079edb2fe9ed80f037ea3963939fcf5e6a1b52"],
  ["enum2016", archive, "GraphysX (2016)/GraphysXdef.h", "9104791e4c252fe6e835b1b4a13d7eebf5f5cb5465f0a8c4934f9d9b2d9a7f9d"],
  ["factory2016", archive, "GraphysX (2016)/ActorFactory.cpp", "2c002ef6b0631a6cb887675b80dd69057b02e26cf46c394870b7d04e7e540916"],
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
assert.match(texts.xml, /Type="5" Geom="6"[^>]*BonedGate\.x" Enabled="true" masse="1" MeshControlled="true"/);
assert.match(texts.body,/NewtonCreateDynamicBody\(m_World, loadCollision\(\),/);
assert.match(texts.body,/NewtonBodySetForceAndTorqueCallback\(pbody, ForceAndTorqueCallback\)/);
assert.match(texts.body,/NewtonBodySetTransformCallback\(pbody, TransformCallback\)/);
assert.match(texts.dynamic,/CLDynamicMesh::ForceNTorque\(\)[\s\S]*?addGravity\(\)/);
assert.match(texts.dynamic,/CLDynamicMesh::Transform\(\)[\s\S]*?matrix_bodyToTV\(\)[\s\S]*?mesh->SetMatrix\(mat\)/);
assert.match(texts.enum2016,/TEAPOT, PLANE, NON_PRIMITIVE, CUSTOM_MESH/);
assert.match(texts.factory2016,/^\s*\/\/CreateActor\("Gate",.*Suzanne1\.DoorGate\.x/m);
const corridor = texts.world.split(/\r?\n/).find(line => line.includes("Corridor.TVM"));
assert.ok(corridor?.trim().startsWith("//"));
console.log("Confirmed 13 source files: mass-one physics mesh and gravity/transform callbacks, both enum revisions, the two commented World1 holes and Corridor study.");
