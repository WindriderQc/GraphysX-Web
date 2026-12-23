// Confirm the separate older Slide1A and RacinX BallZTrack1 constructors and media pairs.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { decodeTvmGeometry } from "./impreza-source.mjs";

const root = path.resolve(import.meta.dirname, "..");
const archive = process.argv.find(arg => arg.startsWith("--archive="))?.slice(10) ?? "C:/Users/Yanik/codes/GraphysX";
const check = process.argv.includes("--check");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const prefix = "Yanik C++ BCKUP/";
const readSource = relative => fs.readFile(path.join(archive, prefix, relative));
const publicJson = async url => JSON.parse(await fs.readFile(path.join(root, "public", url.slice(1))));
const tracks = await publicJson("/assets/ports/archive-ballz-tracks-v3.json");
const model = id => tracks.models.find(entry => entry.id === id);
const sources = [];
const code = async relative => {
  const bytes = await readSource(relative);
  sources.push({ path: prefix + relative, sha256: sha(bytes) });
  return bytes.toString("latin1");
};
const [legacyBallZ, legacyBall, legacyLevel, legacyRings, rScene, rBall, rRings, rObject, rArea, rGlobal] = await Promise.all([
  code("BallZ.cpp"), code("Ball.cpp"), code("Level.cpp"), code("Anneau.cpp"),
  code("RacinX/3DScenes.h"), code("RacinX/CLBallZ.cpp"), code("RacinX/Anneau.cpp"),
  code("RacinX/3DObject.cpp"), code("RacinX/Area.cpp"), code("RacinX/Global.cpp"),
]);
sources.sort((a,b)=>a.path.localeCompare(b.path));
assert.match(legacyBallZ, /LoadLevel\("media\\\\slide1a\.tvm",1\)/i);
assert.match(legacyBallZ, /clBall = new CLBall\(\)/);
assert.match(legacyBall, /LoadTVM\("Media\\\\Ball\.tvm",true,true\)/);
assert.match(legacyBall, /Position\.x = 0; Position\.y =\s*0; Position\.z =\s*0;/);
assert.match(legacyLevel, /cTV_3DVECTOR\(0,-5000,0\)/);
assert.match(legacyLevel, /VecPosAnneaux\[i\]\.y = 0 \+ 100-i/);
assert.match(legacyRings, /CreateSphere\(20,12,12\)/);
assert.match(rScene, /new CL3DObject\("Media\\\\BallZTrack1\.tvm",1,NULL,cTV_3DVECTOR\(0,0,0\),true, 0\)/);
assert.match(rScene, /VecPosAnneaux\[i\]\.y = 0\s+-397/);
assert.match(rScene, /ChaseCamera\(pCameraAim,new cTV_3DVECTOR\(25,100,30\)/);
assert.match(rBall, /BallShell\.tvm", 1, NULL, cTV_3DVECTOR\(-20,310,225\), true, 50/);
assert.match(rBall, /SetOpacity\(\.5\)/);
assert.match(rBall, /BallCtrl\.tvm", 0\.8, NULL, cTV_3DVECTOR\(-20,310,225\), true, 50/);
assert.match(rRings, /stRings\[i\]\.fSize = 0\.25/);
assert.match(rRings, /new CL3DObject\("media\\\\Ring\.tvm"/i);
assert.match(rRings, /Ring\.tvm", stRings\[i\]\.fSize, NULL, cTV_3DVECTOR\(0,1000,0\), true, 0\)/);
assert.match(rRings, /SetColor\(RGBA\(1,1,0,1\),true\)/);
assert.match(rRings, /SetRingPos[\s\S]*?GetMesh\(\)->SetPosition\(pos\.x, pos\.y, pos\.z\)/);
assert.match(rObject, /CreateBody\(fMasse\);[\s\S]*?AddMesh\(iPhysicBody, Mesh, cTV_BODY_CONVEXHULL, true\)/);
assert.match(rObject, /SetDamping\(iPhysicBody,0\.00001, new cTV_3DVECTOR\(0\.00001,0\.00001,0\.00001\)\)/);
assert.match(rArea, /SetGlobalGravity\(new cTV_3DVECTOR\(0, -9\.800908285f, 0\)\)/);
assert.match(rArea, /Simulate\(clTV3D->GetTimeElapsed\(\) \* 0\.0025f\)/);
assert.match(rGlobal, /SetbUSE_TV_PHYSICS\(true\)/);

const media = [];
async function paired(name, expected) {
  const copies = ["cpp/Release/Media/", "BallZ 2011/Release/Media/"].map(dir => dir + name);
  const [first, second] = await Promise.all(copies.map(readSource));
  assert.deepEqual(first, second, name);
  const sha256 = sha(first);
  if (expected) assert.equal(sha256, expected, name);
  media.push({ name, sha256, copies: copies.map(file => prefix + file) });
  return first;
}
const slide = model("slide1a-legacy-active"), track = model("ballz-track1"), ball = model("ball-tvm-atmel");
await paired("Slide1a.tvm", slide.sourceSha256);
await paired("BallZTrack1.tvm", track.sourceSha256);
await paired("Ball.tvm", ball.sourceSha256);

async function ballPart(name, assetId, url, size, opacity) {
  const native = decodeTvmGeometry(await paired(name), name), asset = await publicJson(url), mesh = asset.meshes[0];
  assert.equal(asset.vertexCount, native.vertexCount);
  assert.equal(asset.triangleCount, native.triangleCount);
  assert.deepEqual(mesh.indices, native.indices);
  let maxPositionDifference = 0;
  for (let i=0;i<native.positions.length;i++) maxPositionDifference = Math.max(maxPositionDifference, Math.abs(native.positions[i]-mesh.positions[i]));
  assert.ok(maxPositionDifference < .00051);
  return { assetId, url, nativeBounds: native.bounds, fitSize: Math.max(...native.bounds.size), size, opacity, mass: 50,
    meshName: mesh.name, materialName: mesh.materials[0].name, maxPositionDifference };
}
const shell = await ballPart("Ball/BallShell.tvm", "archive-ballshell", "/assets/ports/archive-ballshell.json", 1, .5);
const control = await ballPart("Ball/BallCtrl.tvm", "archive-ballctrl", "/assets/ports/archive-ballctrl.json", .8, 1);
const ringUrl = "/assets/ports/impreza/models/ring.json", ring = await publicJson(ringUrl);
await paired("ring.tvm", ring.provenance.sourceSha256);

const manifest = {
  schema: "graphysx.legacy-ballz-hosts/v1", sources, media,
  hosts: {
    "slide1a-legacy-active": { id: "archive-slide1a-host", label: "Slide 1A · assemblage C++", track: slide.id, trackPosition: [0,-5000,0],
      ball: { id: ball.id, position: [0,0,0], size: 1 },
      rings: { count: 100, first: [0,100,0], step: [10,-1,10], radius: 20, color: "#ffff00" } },
    "ballz-track1": { id: "archive-racinx-ballz-host", label: "RacinX · BallZ Track 1", track: track.id, trackPosition: [0,0,0],
      ball: { position: [-20,310,225], shell, control },
      rings: { count: 100, first: [0,-397,0], step: [10,0,10], assetId: "archive-racinx-ring", url: ringUrl, nativeBounds: ring.sourceBounds, size: .25 },
      physics: { active: true, collider: "convex-hull", gravity: [0,-9.800908285,0], damping: .00001,
        elapsedMultiplier: .0025, ringMass: 0, ringColor: "#ffff00", ringConstructorPosition: [0,1000,0], ringPlacementWrites: "mesh" },
      camera: { initial: [400,300,200], fov: 45, chaseOffset: [25,100,30], smoothing: 100 }, sky: "clearblue" },
  },
};
const file = path.join(root,"src/content/legacy-ballz-hosts.json"), bytes = Buffer.from(JSON.stringify(manifest));
if (check) assert.deepEqual(await fs.readFile(file), bytes);
else await fs.writeFile(file, bytes);
console.log(JSON.stringify({check,hosts:Object.keys(manifest.hosts),media:media.length,sources:sources.length}));
