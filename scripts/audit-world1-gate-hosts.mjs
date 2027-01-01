// Recheck the source call sites without executing or changing either archive.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { decodeTvmGeometry, webTvmMesh } from "./impreza-source.mjs";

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
assert.match(texts.converter,/p\.scale = cTV_3DVECTOR\(e->Scale->x, e->Scale->y, e->Scale->z\)/);
assert.match(texts.converter,/p\.masse = e->Masse;/);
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
assert.match(texts.body,/case eGeometry::CUSTOM_MESH:\s*Collision = BuildCustomBody\(mesh, !stParam.masse, m_World\)/);
assert.match(texts.body,/NewtonCreateConvexHullFromMesh\(World, nMesh, 0\.05f, 666\)/);
assert.match(texts.body,/if \(stParam.masse != 0\)[^\n]*\s*\{\s*matrix_setMass\(\)/);
for (const [axis, a, b] of [["x","y","z"],["y","x","z"],["z","x","y"]]) {
  assert.ok(texts.body.includes(`inertie.m_${axis} = 0.7f * stParam.masse * (stParam.scale.${a} * stParam.scale.${a} + stParam.scale.${b} * stParam.scale.${b}) / 12;`));
}
assert.match(texts.body,/NewtonBodySetMassMatrix\(pbody, stParam.masse, inertie.m_x, inertie.m_y, inertie.m_z\)/);
assert.match(texts.xml,/BonedGate\.x" Enabled="true" masse="1"[^>]*>\s*<Pos x="0" y="5" z="15" \/>\s*<Scale x="1" y="1" z="1" \/>/);
assert.match(texts.dynamic,/CLDynamicMesh::ForceNTorque\(\)[\s\S]*?addGravity\(\)/);
assert.match(texts.dynamic,/CLDynamicMesh::Transform\(\)[\s\S]*?matrix_bodyToTV\(\)[\s\S]*?mesh->SetMatrix\(mat\)/);
assert.match(texts.enum2016,/TEAPOT, PLANE, NON_PRIMITIVE, CUSTOM_MESH/);
assert.match(texts.factory2016,/^\s*\/\/CreateActor\("Gate",.*Suzanne1\.DoorGate\.x/m);
const corridor = texts.world.split(/\r?\n/).find(line => line.includes("Corridor.TVM"));
assert.ok(corridor?.trim().startsWith("//"));
console.log("Confirmed 13 source files: XML mass field, physics callbacks, enum revisions and the commented World1 holes and Corridor study.");

const evidence = JSON.parse(await fs.readFile(new URL("./fixtures/world1-suzanne-room.json", import.meta.url)));
const datalake = arg("datalake") ?? "E:/Media/Datalake";
const archiveFiles = new Map();
for (const pin of evidence.sources) {
  const [root, ...parts] = pin.path.split("/");
  const bytes = await fs.readFile(path.join(root === "archive" ? archive : datalake, ...parts));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), pin.sha256, pin.path);
  archiveFiles.set(pin.path, bytes.toString("latin1"));
}
const older = file => archiveFiles.get("datalake/bckup/Code/" + file);
const screen = older("Scene3D/GamePlayScreen.cpp");
const loader = older("Scene3D/SceneBuilder.cpp");
const object = older("Scene3D/Obj3D.h");
const physics = older("GraphysX/PhysGeom.cpp");
assert.match(older("Scene3D/Scene3D.vcxproj"), /ClCompile Include="SceneBuilder.cpp"/);
assert.match(screen, /vecLevels\.push_back\(BallZLevel\("[^"]*Suzanne2\.xml", "[^"]*Suzanne2\.ASCII", true/);
assert.match(screen, /currentScene3D = Builder.Deserialized\(vecLevels\[iCurrentLevel\]\.XMLFile\);[^\n]*\s*Builder.BuildXMLScene\(currentScene3D/);
assert.match(loader, /serializer->Deserialize\(reader\)/);
assert.match(loader, /case eObjet::PHYSICCUSTOM:\s*\{\s*newMesh = m_graphysX->pActiveScene->addDynamicMesh\(\s*xmlToParam\(eGeometry::CUSTOM_MESH, Obj\),\s*\(ePHYSMAT\)Obj->physMat,texName, Obj->Masse\)/);
assert.match(object, /\[XmlAttribute\]\s*float Masse;/);
assert.match(object, /Masse = NULL;/);
assert.match(older("GraphysX/GraphysXdef.h"), /VERTEXSTRIP, V1_3/);
assert.match(older("GraphysX/GraphysXdef.h"), /MAX_PHYSICS_FPS\s+60\.0f/);
assert.match(older("GraphysX/Scene.cpp"), /new CLDynamicMesh\(World, stGeom, physMat, masse\)/);
assert.match(older("GraphysX/MeshPrimitive.cpp"), /case eGeometry::CUSTOM_MESH:\s*res = mesh->LoadXFile/);
assert.match(physics, /if \(masse != 0\)[^\n]*\s*\{\s*matrix_setMass\(\);/);
assert.match(physics, /BuildCustomBody\(mesh, !fMasse, m_World\)/);
assert.match(physics, /if \(isStatic\)\s*\{\s*MeshCollision = NewtonCreateTreeCollision\(World, 666\)/);
assert.match(physics, /mat.m42 = stParam.pos.y-stParam.scale.y\/2/);
assert.match(physics, /NewtonCreateBox\(m_World, stParam.scale.x\*2, stParam.scale.y, stParam.scale.z\*2/);
assert.match(loader, /float\(Scene2Build->mapSize \/ 2\), -0.05f/);
assert.match(loader, /float\(Scene2Build->mapSize \/ 2\),\s+2.0f/);
assert.match(older("GraphysX/ActorFactory.cpp"), /^\s*\/\/CreateActor\("Gate",.*Suzanne1\.DoorGate\.x/m);
assert.equal(archiveFiles.get("datalake/Codes/Scene3D/SceneBuilder.cpp"), loader);
assert.equal(archiveFiles.get("datalake/Codes/Scene3D/GamePlayScreen.cpp"), screen);
assert.equal(new Set(evidence.sources.filter(pin => pin.path.endsWith("/World1Elevator1.TVM")).map(pin => pin.sha256)).size, 1);
console.log("Confirmed V1_3 loader, case-sensitive Masse, static collision tree, floor dimensions and the identical World1 elevator copies.");

const common = JSON.parse(await fs.readFile(new URL("../src/content/common-scenes.json", import.meta.url)));
for (const file of ["room.tvm", "sky.tvm"]) {
  const bytes = await fs.readFile(path.join(archive, "common", file));
  const record = common.scenes.find(scene => scene.source === "common/" + file);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), record.sha256.toLowerCase(), file);
  const source = decodeTvmGeometry(bytes, file);
  assert.deepEqual(source.indices, record.indices);
  assert.deepEqual(source.faceMaterials, record.materialIndexByTriangle);
  assert.equal(webTvmMesh(source).rewoundTriangles, source.triangleCount);
  for (const [key, values] of Object.entries({ positions: source.positions, normals: source.normals, uvs: source.uvs })) {
    assert.equal(values.length, record[key].length);
    values.forEach((value, index) => {
      const expected = key === "uvs" && index % 2 ? 1 - value : value;
      assert.ok(Math.abs(record[key][index] - expected) < 0.000001, file + " " + key + " " + index);
    });
  }
  const names = bytes.toString("latin1").match(/[a-z_0-9]+\.dds/gi);
  const bindings = record.materials.flatMap(material => [material.colorMap, material.normalMap].filter(Boolean).map(name => path.basename(name)));
  assert.deepEqual(names, bindings);
  for (const name of new Set(names)) {
    const original = await fs.readFile(path.join(archive, "common", name));
    const web = await fs.readFile(new URL("../public/assets/textures/common/" + name, import.meta.url));
    assert.ok(original.equals(web), name);
  }
  console.log(file + ": " + source.triangleCount + " triangles, " + source.groups.length + " groups, " + new Set(names).size + " original DDS textures.");
}
