// Read only pinned Git objects. The 2011 binary contains the BallZ branch,
// but its startup argument is 777 (default), not 999 (BallZ).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { decodeTvmGeometry } from "./impreza-source.mjs";

const archive = process.argv.find(arg => arg.startsWith("--archive="))?.slice(10);
assert.ok(archive, "Pass --archive=path/to/GraphysX");
const revision = "f4cf357bc98cfad689d7a40a07fdd2dd0dc15d25";
const folder = "Yanik C++ BCKUP/BallZ 2011/";
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const ports = new URL("../public/assets/ports/", import.meta.url);
const output = async (name, data) => {
  const file = new URL(name, ports);
  const bytes = Buffer.from(JSON.stringify(data) + "\n");
  if (process.argv.includes("--check")) {
    assert.equal(sha256(Buffer.from((await readFile(file, "utf8")).replaceAll("\r\n", "\n"))), sha256(bytes), name);
  } else await writeFile(file, bytes);
};
const evidence = JSON.parse(await readFile(new URL("native-gameplay-v5.json", ports)));
const sources = [];
function archived(file, prefix = folder) {
  const path = prefix + file;
  const bytes = execFileSync("git", ["--no-optional-locks", "-C", archive, "show", revision + ":" + path]);
  const fixture = evidence.sources.find(item => item.path === path);
  // v5 captured Windows checkout bytes. This pass hashes Git blobs (LF).
  if (fixture) {
    const crlf = Buffer.from(bytes.toString("latin1").replaceAll("\n", "\r\n"), "latin1");
    assert.equal(sha256(crlf), fixture.sha256, path);
  }
  sources.push({ family: "ballz2011", path, bytes: bytes.length, sha256: sha256(bytes) });
  return bytes;
}
const code = {};
for (const file of ["Template.vcproj", "Main.cpp", "Simulation.cpp", "Area.cpp", "TV3D.h", "3DScenes.h",
  "Scene.cpp", "TV3DMoteur.cpp", "Global.cpp", "Clock.cpp", "Anneau.cpp", "3DObject.cpp", "CLBallZ.cpp",
  "CLBallZ.h", "Elevator.cpp", "Input.cpp"]) code[file] = archived(file).toString("latin1");
assert.match(code["Area.cpp"], /^\s*Load3DScene\(MODULE_LOADING_SCENE\)/m);
assert.match(code["3DScenes.h"], /ChaseCamera\(pCameraAim,new cTV_3DVECTOR\(0,25,-50\)/);
const exe = archived("Release/Template.exe"), obj = archived("Release/Area.obj");
assert.equal(exe.readUInt32LE(0x212d), 777);
assert.equal(exe[0x212c], 0x68); // push imm32
assert.equal(exe[0x2134], 0xe8); // call Load3DScene
assert.equal(0x2139 + exe.readInt32LE(0x2135), 0x22b0);
assert.deepEqual(exe.subarray(0x212c, 0x2135), obj.subarray(0xf089, 0xf092));
assert.deepEqual([0x2326, 0x232f, 0x233c].map(at => exe.readUInt32LE(at)), [666, 888, 999]);
for (const name of ["Level0", "FinishStation"]) assert.ok(exe.includes("Media\\" + name + ".tvm"));
for (const name of ["Level1", "Map1", "SlideLong1"]) assert.ok(!exe.toString("latin1").toLowerCase().includes(name.toLowerCase() + ".tvm"));

const media = file => archived("Release/Media/" + file);
const alias = file => archived(file, "Archive/bckup/BallZ2015.bckup/Media/");
const level = media("Level0.TVM");
assert.equal(sha256(level), sha256(alias("SlideLarge.TVM")));
assert.equal(sha256(media("Level1.TVM")), sha256(alias("SlideLong1.TVM")));
assert.equal(sha256(media("Map1.TVM")), sha256(archived("BallZ/Map1.TVM")));
const fire = decodeTvmGeometry(media("Ball/BallFire.TVM"), "BallFire");
const existingFire = JSON.parse(await readFile(new URL("archive-ballfire.json", ports)));
assert.equal(existingFire.vertexCount, fire.vertexCount);
assert.equal(existingFire.triangleCount, fire.triangleCount);
assert.deepEqual(existingFire.meshes[0].indices, Array.from(fire.indices));
assert.ok(existingFire.meshes[0].positions.every((n, i) => Math.abs(n - fire.positions[i]) <= .0005));

const models = {};
for (const [key, file, bytes, scale] of [
  ["track", "Level0.TVM", level, .5],
  ["station", "FinishStation.TVM", media("FinishStation.TVM"), .5],
  ["ring", "ring.tvm", media("ring.tvm"), .25],
]) {
  const source = folder + "Release/Media/" + file;
  const mesh = decodeTvmGeometry(bytes, source);
  const { positions, normals, uvs, indices, vertexCount, triangleCount, bounds } = mesh;
  const id = "ballz-2011-" + key + "-v1";
  // agent-world-assets mirrors Z and recentres each mesh. Restore its actual
  // centre at the host scale so both static bodies share the TVM origin.
  const position = bounds.min.map((v, i) => (v + bounds.max[i]) * .5 * scale * (i === 2 ? -1 : 1));
  models[key] = { id, position, fitSize: Math.max(...bounds.size) * scale, vertexCount, triangleCount };
  const material = { name: "StdMat", color: key === "ring" ? [1, 1, 0] : [.8, .8, .8],
    specular: [.2, .2, .2], specularPower: 20, emissive: [0, 0, 0] };
  // The two static TVMs store zero normals. Let the shared loader compute
  // creased normals, otherwise every facet gets the same flat ambient colour.
  const hasNormals = normals.some(v => v !== 0);
  await output(id + ".json", { catalog: { label: "BallZ 2011 · " + file }, source, sourceSha256: sha256(bytes),
    provenance: { archiveSource: source, normals: hasNormals ? "TVM" : "Generated from the recovered faces" },
    bounds, vertexCount, triangleCount, meshCount: 1,
    meshes: [{ name: file, positions, ...(hasNormals && { normals }), uvs, indices, vertexCount, triangleCount, materials: [material] }] });
}
const profile = {
  id: "ballz-2011-level0", base: "level0", kind: "experiment", label: "BallZ 2011 · Level 0 · C++",
  summary: "Descends la piste jusque dans la station. Cet essai C++ ne compte ni points ni tours. Les anneaux sont des repères. La course chronométrée reste dans la Cup sous Great Slide.",
  cameraNote: "La caméra suit la position de la bille sans tourner avec elle. La scène 999 est présente dans le programme de 2011. Son démarrage sur 777 laisse cette branche inactive.",
  sources: Object.keys(code).map(file => folder + file),
};
evidence.profiles.push(profile);
evidence.sources.push(...sources);
evidence.ballz2011 = { revision, models, startup: 777, scene: 999, entryCamera: { position: [0,100,-150], target: [0,5,0] },
  chase: { offset: [0,25,-50], targetOffset: [0,0,0], speed: 100, fov: 45 },
  limits: "Activation Web de la branche 999. Commandes, éclairage, intégration Rapier et suivi sans délai adaptés. Map1 et Level1 restent des défis Web sans chargeur attesté." };
await output("native-gameplay-v6.json", evidence);
console.log(JSON.stringify({ revision, profiles: evidence.profiles.length, sources: sources.length, models: Object.keys(models) }));
