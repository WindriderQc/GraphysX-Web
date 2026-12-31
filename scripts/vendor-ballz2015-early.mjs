// Restore the active props from the earlier BallZ2015 C++ scene, with
// a separately identified Corridor experiment. All archive reads are read-only.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { decodeTvmGeometry, webTvmMesh } from "./impreza-source.mjs";
import { decodeXmlMaterials } from "./archive-xml-source.mjs";

const root = path.resolve(import.meta.dirname, "..");
const archive = process.argv.find(arg => arg.startsWith("--archive="))?.slice(10);
const check = process.argv.includes("--check");
assert.ok(archive, "Supply --archive=path/to/GraphysX");
const media = "Archive/bckup/BallZ2015.bckup/Media/";
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const read = file => fs.readFile(path.join(root, file));
async function original(file, digest) {
  const data = await fs.readFile(path.join(archive, file));
  assert.equal(sha(data), digest, file);
  return data;
}
async function publish(file, value) {
  const bytes = Buffer.from(JSON.stringify(value) + "\n");
  if (check) assert.deepEqual(await read(file), bytes, file);
  else await fs.writeFile(path.join(root, file), bytes);
}
const sources = [
  ["Archive/bckup/BallZ2015.vcxproj", "cd165ddc02f7007ca7a43065438db8676b563bf1b3435a13bb8d5530e20fcb01"],
  ["Archive/bckup/3DScenes.cpp", "2fb0a6388d1275c4ac545cf38a47e1086ee38bfaf6f656ea98cdea761f68e445"],
  ["Archive/bckup/TV3DMoteur.cpp", "3ff8094778176a7ba9e47d35561fb13f5935d23022479fb74f292530f96eed6a"],
  ["Archive/bckup/VoieLactee.cpp", "a3210aa58d7f8d77820a0a72f17d1604026d8b3bffe594e7240855bf2a68b963"],
  ["Archive/bckup/3DObject.cpp", "73da67aee5ce41352ac0a9d329eb3a93ebc7abdbf4a9cb0ccee958a1dc04aa9e"],
  ["Archive/bckup/Anneaux.h", "1a2cd6b9bf4834db36787954ded7c6e31d328ff0518a62374c3ca15776ffcfcd"],
  ["Archive/bckup/Camera.cpp", "fc0737e1d450e2e465c6ed0d7f17effbda4b45aefd163d5c3c486b1a2399f835"],
  ["Archive/bckup/CLBallZ.cpp", "9a1d7d6d1b75b45358126f4a0dd536ade924dfbc442cac8be3b70d7161370bf8"],
  ["Archive/bckup/Displayer.cpp", "5a92cbdbbca8d2b555c45f96ad4995174102c82c78ec4459b7d76e09c2124303"],
  ["Archive/bckup/Speedo.cpp", "e32f71e993f45d1135e1ac293b21bda93c9ddc308a46e4fffa9804400b92bea9"],
  ["Archive/bckup/stdafx.h", "de904c4b86ab35392f9e3ccc2038c7e15f0aebace2c9de1363f79e901a1d2066"],
  ["Archive/bckup/Sound.cpp", "327935629ff3107c503be0e2d1e188b08f2d5b3e20689ef48a326077e7dd3305"],
  ["Archive/bckup/Area.cpp", "002e8bc758e1bc03aee51e4ea467e49d8a090a141a0af6996772debfdb732e71"],
  ["Archive/bckup/Clock.cpp", "7d392d588580c847eb02a1ab5f02a6a8dce702010b8e7bd3734b4a34a4c8909a"],
  ["Archive/bckup/Atmosphere.h", "f73d3ed4ebf59ddc2565fa63f3d69d241f50ef86e62e4dcdb2feb5162676590e"],
  ["Archive/bckup/Atmosphere.cpp", "45d381180313cab7e02fc4f27b6ebebddb5e100bc22dbf102fddae3cc3ca8e4e"],
  ["Archive/bckup/TV3DInterface.cpp", "837697efb2750f15ae711584005bd058bbc3441dcda1e936c832565c801d349e"],
];
const text = {};
for (const [file, hash] of sources) text[path.basename(file)] = (await original(file, hash)).toString("latin1");
assert.match(text["BallZ2015.vcxproj"], /ClCompile Include="3DScenes\.cpp"/);
const setup = text["3DScenes.cpp"].split("void CLBallZScene::SetupScene(void)")[1].split("void CLBallZScene::Render(")[0];
const active = setup.replace(/\/\*[\s\S]*?\*\//g, "").split(/\r?\n/).filter(line => !line.trimStart().startsWith("//")).join("\n");
for (const token of ["new CLFormation(NbrFlyers, 2, false)", 'new CL3DObject(CUBE, "RefCube"', 'new CL3DObject(CUSTOM, "RefCubeBlender"', 'new CL3DObject(CUSTOM, "Finish"', "CreateBoxTrianglePile(2.0f,", "clPlanePATH->SetSpeed(4)", "new CLVoieLactee(World)"])
  assert.ok(active.includes(token), token);
assert.ok(!active.includes("World1LevelHole") && !active.includes("Corridor.TVM"));
assert.match(text["3DObject.cpp"], /\/\/Mesh->SetScale\(Scale\.x, Scale\.y, Scale\.z\)/);
assert.match(text["TV3DMoteur.cpp"], /pos\.y \+ \(NbrEtage - iEtage\)\*BoxSize/);
assert.match(text["Anneaux.h"], /XmlSplineRead\("Media\\\\Anneaux\.xml"\)/);
const scene = text["3DScenes.cpp"];
const ball = text["CLBallZ.cpp"];
const rings = text["Anneaux.h"];
assert.match(active, /new CLAnneaux\(World, IDParticleTex, YELLOW_RGBA\)/);
assert.match(active, /new CL3DObject\(CUBE, "TestKinematic", NULL, iYellowtwowaysignTex, cTV_3DVECTOR\(2, 2, 2\), cTV_3DVECTOR\(0\.5f, 0\.5f, 0\.5f\), true, 2\.0f, PHYSICALL, woodID, World\)/);
assert.match(active, /SliderDirection\(0\.0f, 2\.0f, 3\.0f\)/);
assert.match(scene, /ElevatorPhysID, BallPhysID, NULL, NULL, ElevatorContactProcess/);
assert.match(scene, /bIsOnElevator\)[\s\S]*?case GATE0:[\s\S]*?GetPosition\(\)\.z < 40[\s\S]*?NewtonBodySetVelocity[\s\S]*?else iElevatorGate = GATE1/);
assert.match(scene, /clTV3D->DrawSpline\(clPlanePATH->GetSpline\(\), WHITE_RGBA\)/);
assert.match(scene, /clAtmosphere->UpdateAndRender\(lTimeOfDay,-1\)/);
assert.match(text["Area.cpp"], /pActiveScene->Render\(clClock->getTimeOfDay\(\)\)/);
assert.match(text["Area.cpp"], /clClock->update\(clGlobalVar->fTimeElapsed\)/);
assert.match(text["TV3DInterface.cpp"], /fTimeElapsed = clTV3D->pTV->AccurateTimeElapsed\(\)/);
assert.match(text["Atmosphere.cpp"], /clGlobalVar->fDayNightAlpha = fAlpha/);
assert.match(text["Displayer.cpp"], /BufferAlpha, "%f", clGlobalVar->fDayNightAlpha/);
const dayMilliseconds = Number(text["Atmosphere.h"].match(/#define MILLISEC_PER_DAY (\d+)/)[1]);
const timeScale = Number(text["Clock.cpp"].match(/lTimeScale = (\d+);/)[1]);
assert.equal(dayMilliseconds / timeScale / 1000, 43.2);
const skies = {};
for (const [look, name] of [["day", "SkyX"], ["night", "ClearNight"]]) {
  const id = name.toLowerCase();
  const faces = {};
  for (const face of ["front", "back", "left", "right", "up", "down"]) {
    const file = face + ".jpg";
    assert.ok(scene.toLowerCase().includes(["media", "sky", id, file].join("\\\\")));
    const copy = "Yanik C++ BCKUP/BallZ 2011/Release/Media/Sky/" + name + "/" + file;
    const bytes = await fs.readFile(path.join(archive, copy));
    assert.deepEqual(bytes, await read("public/assets/sky/" + id + "/" + file));
    faces[face] = sha(bytes);
  }
  skies[look] = { id, faces };
}
assert.match(active, /new CLBallZ\(World, cTV_3DVECTOR\(0, 0\.05f, 0\), 0\.02f, 1, BallPhysID\)/);
assert.match(scene, /FinishID, BallPhysID, NULL, NULL, FinishLineContactProcess/);
assert.match(scene, /bIsFinishline\)\{\s*clBallZ->SetPosition\(cTV_3DVECTOR\(0, 0\.1f, 0\)[\s\S]*?clPlanePATH->SetSpeed\(4\);[\s\S]*?iLap = clDisplayer->iLap \+ 1/);
assert.match(scene, /stGamePad\.b0[\s\S]*?fThrottleStep[\s\S]*?vNewtonTorque\.x = vTorque\.z;[\s\S]*?vNewtonTorque\.z = -vTorque\.x;/);
assert.match(scene, /stGamePad\.b1[\s\S]*?bJumping = true/);
assert.match(scene, /stGamePad\.b2 \|\| clInput->stKeyboard\.Pressedkey == cTV_KEY_C/);
assert.match(scene, /NewtonUpdate\(World, \(1 \/ 160\) \* clGlobalVar->fTimeElapsed\)/);
assert.match(text["stdafx.h"], /#define GRAVITY 9\.81f[\s\S]*?#define SCALE 1;/);
assert.match(ball, /fThrottleStep = 0\.05f;[\s\S]*?fMaxThrottle = 0\.5f;/);
assert.match(ball, /bAllowJumps[\s\S]*?Jump\.m_y = 1000 \* SCALE;[\s\S]*?PlaySound\(3\);/);
assert.match(ball, /NewtonBodyAddTorque\(body, &Torque\.m_x\)/);
assert.match(rings, /cTV_3DVECTOR\(0\.05f, 0\.05f, 0\.05f\)/);
assert.match(rings, /NewtonCollisionCollide[\s\S]*?nHits > 0[\s\S]*?PlaySound\(2\);[\s\S]*?iScore = clDisplayer->iScore \+ 1;/);
assert.match(rings, /CreateEmitter\(cTV_EMITTER_BILLBOARD, 16\)[\s\S]*?SetEmitterPower\(IDEmit, 0\.15f, 1\)[\s\S]*?SetEmitterSpeed\(IDEmit, 100\)/);
assert.match(text["Sound.cpp"], /iCoin = LoadSound\("Media\\\\Sounds\\\\Coin.wav"[\s\S]*?iJump = LoadSound\("Media\\\\Sounds\\\\Jump.wav"/);
assert.match(text["Speedo.cpp"], /VLength\(&vSpeed\) \/ fTimeElapsed\) \* 1000/);
assert.match(text["Displayer.cpp"], /iScore = 0;[\s\S]*?iLap = 0;[\s\S]*?BufferTime[\s\S]*?BufferScore[\s\S]*?BufferLap[\s\S]*?BufferSpeed[\s\S]*?BufferAlpha/);
assert.match(text["3DScenes.cpp"], /Pressedkey == cTV_KEY_R[\s\S]*?clBallZ->clShell->Mesh->GetPosition\(\)[\s\S]*?XmlSplineAddNode\(pos, "Media\\\\Anneaux\.xml"\)/);
assert.match(text["3DScenes.cpp"], /SetChase\(cTV_3DVECTOR\(0, 0\.3f, -0\.15f\), cTV_3DVECTOR\(0, 0, 0\), 50\)/);
assert.match(text["Camera.cpp"], /ChaseCamera\(pCameraAim, &EndPos, &LookAtInMesh, fSpeed, true\)/);
assert.match(text["Camera.cpp"], /SetViewFrustum\(60, 20000, 1\.0f\)/);
assert.match(text["TV3DMoteur.cpp"], /TiXmlElement NewPoint\("point"\);[\s\S]*?SetDoubleAttribute\("x", vec\.x\)[\s\S]*?SetDoubleAttribute\("y", vec\.y\)[\s\S]*?SetDoubleAttribute\("z", vec\.z\)[\s\S]*?InsertEndChild\(NewPoint\)/);
const draft = await original(media + "Anneaux.xml", "4211777da68fd841e1a97729cfbbeff3522b453d13cf012227a1c89e3a10197c");
const laterRings = await original("Archive/bckup/BallZ2015.bckup/Anneaux.h", "2d4f2f0132823a00dc3ddbe2b6b15e2b700df2707575d1e7a42c3e971d0b9813");
const laterActive = laterRings.toString("latin1").replace(/\/\*[\s\S]*?\*\//g, "");
assert.match(laterActive, /Media\\\\Suzanne1\.obj/);
assert.ok(!laterActive.includes("Anneaux.xml"));
assert.match(draft.toString("utf8"), /<Spline>\s*<point x=/);
assert.equal([...draft.toString("utf8").matchAll(/<point\s/g)].length, 60);
assert.match(text["VoieLactee.cpp"], /clMoon->RotateAround\( -0\.003f \* clGlobalVar->fTimeElapsed/);

const textures = [
  ["yellowtwoway.jpg", "/assets/threejs-playground/textures/twoway.jpg", "4998527ace4e853954e77ec5b937024cb2d2e23064fbbde4a039224e978a2b21"],
  ["Damier.jpg", "/assets/textures/Damier.jpg", "c3fb43cddbfb21b9469e4c2042904bda289e90192bd7c97153b0ea40e1fd9c84"],
  ["FireArrow800.JPG", "/assets/textures/ball/FireArrow800.jpg", "748394f0d3d5308f410f71a7ec0f5e888ee8f708654ad140a73cd026cfcb569f"],
];
for (const [file, url, hash] of textures) assert.deepEqual(await original(media + file, hash), await read("public" + url));
const definitions = [
  { id: "ballz2015-ref-cube-native", file: "BlenderRefBox3ds.TVM", hash: "2a557a47618303cfaee45520e1a4ad756ec894adad5d619380a47e4f06ef3a34", texture: textures[0][1], triangles: 12, vertices: 8 },
  { id: "ballz2015-finish-native", file: "Finish.TVM", hash: "4ea60379af204bbb46c06a7837280339cfbef8094b3ee94cffca0f49af973be7", texture: textures[1][1], triangles: 12, vertices: 20 },
  { id: "world1-corridor-native", file: "Corridor.TVM", hash: "b84b402376d67385b4ab1e6806cb65b441cd62593e4fc361f31181e5d5b3ff39", triangles: 12, vertices: 12 },
];
const reference = await original(media + "RefCube.TVM", definitions[0].hash);
assert.deepEqual(reference, await original(media + definitions[0].file, definitions[0].hash));

const records = [];
const geometryByFile = new Map();
for (const item of definitions) {
  const file = media + item.file;
  const bytes = await original(file, item.hash);
  const geometry = decodeTvmGeometry(bytes, file);
  geometryByFile.set(item.file, geometry);
  assert.deepEqual([geometry.vertexCount, geometry.triangleCount], [item.vertices, item.triangles]);
  const rawMaterials = decodeXmlMaterials(bytes, geometry);
  const { positions, normals, indices, uvs, groups } = webTvmMesh(geometry);
  const url = "/assets/ports/" + item.id + ".json";
  await publish("public" + url, {
    source: item.file, sourceSha256: item.hash, sourceBounds: geometry.bounds,
    provenance: { archiveSource: file, coordinates: "web-origin", rawMaterials,
      materialBinding: item.texture ? "CL3DObject::SetTexture overrides all groups" : "commented native Corridor study" },
    meshes: [{
      name: item.file, positions, indices, uvs, groups,
      ...(normals.some(value => Math.abs(value) > 1e-6) ? { normals } : {}),
      materials: rawMaterials.map(record => ({
        name: record.name, color: record.color,
        ...(item.texture ? { textureUrl: item.texture, textureFlipY: false } : {}),
      })),
    }],
  });
  records.push({ id: item.id, source: file, sourceSha256: item.hash, url,
    vertices: item.vertices, triangles: item.triangles, nativeBounds: geometry.bounds });
}

const master = decodeTvmGeometry(await original(media + "Level3.TVM", "b7a01c20a40275d7d9049c1a3800131923135f2d9e1ab1ca07b1f8774e3999fb"), "Level3.TVM");
function faces(mesh) {
  return Array.from({ length: mesh.triangleCount }, (_, i) => mesh.indices.slice(3 * i, 3 * i + 3)
    .map(index => mesh.positions.slice(3 * index, 3 * index + 3).join(",")).sort().join("|"));
}
const masterFaces = new Set(faces(master));
const corridorMatches = faces(geometryByFile.get("Corridor.TVM")).filter(face => masterFaces.has(face)).length;
assert.equal(corridorMatches, 0, "Corridor.TVM is a distinct study rather than a World1 partition");
const planeHash = "a2a5aa1187fa35e780cd062cb8ee600580bf25cae47ab89247174b0b1eb04991";
await original(media + "Airplane/AirplaneLP.TVM", planeHash);
assert.equal(JSON.parse(await read("public/assets/ports/archive-xml-airplane-lp.json")).sourceSha256, planeHash);

await publish("src/content/ballz2015-early.json", {
  schema: "graphysx.ballz2015-early/v1", sources, models: records, corridorMatches,
  atmosphere: { dayMilliseconds, timeScale, skies, mediaCopy: "Yanik C++ BCKUP/BallZ 2011/Release/Media/Sky/" },
  gameplay: { ringRadius: .05, maximumTorque: .5, throttleStep: .05, jumpForce: 1000,
    finishReturn: [0, .1, 0], finishFriction: [.8, .99], finishElasticity: .1, planeSpeed: 4 },
  authoring: { sourceKey: "R", sourceFile: "Media/Anneaux.xml", draftSource: media + "Anneaux.xml",
    draftSha256: sha(draft), root: "Spline", element: "point", chase: { offset: [0, .3, -.15], speed: 50, fov: 60 } },
  referenceAlias: "RefCube.TVM", airplane: { source: media + "Airplane/AirplaneLP.TVM", sourceSha256: planeHash },
  placements: {
    formation: { first: [-25, 0, 20], count: 8, spacing: 5, size: 1.5 },
    referenceCube: { position: [4, 1, 0], size: 1, mass: 2 },
    testKinematic: { position: [2, 2, 2], size: .5, mass: 2 },
    referenceModel: { position: [8, 1, 0], mass: 2 },
    marker: { position: [0, 10, 0], size: .1 },
    finish: [0, 0, 0],
    airplane: [3, 15, 0],
    column: { first: [2, -8, 7], count: 10, size: 1, mass: .075 },
    pile: { base: [0, 5, 0], rows: 6, size: 2, mass: .075 },
    ball: { position: [0, .05, 0], radius: .02, mass: 1 },
    planets: [
      { name: "Earth", position: [-10, 15, 0], radius: 6, texture: "earth-surface", spin: .02 * 60 },
      { name: "EarthClouds", position: [-10, 15, 0], radius: 6.1, texture: "earth-clouds", spin: .06 * 60 },
      { name: "Moon", position: [-8, 14, -10], radius: 2, texture: "moon", spin: 0 },
      { name: "Mars", position: [-25, 15, 0], radius: 12, texture: "mars", spin: 0 },
      { name: "Venus", position: [-35, 15, 0], radius: 4, texture: "venus", spin: 0 },
    ],
  },
});
console.log("Early BallZ2015: 3 native TVM assets, authored active placement receipts, Corridor distinct from World1.");
