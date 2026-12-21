// Rebuild the recovered Gate1 actor from the exact X exports and the TV3D
// measurements. Archive inputs are opened read-only. Only the Web product
// and the optional measurement fixture are written.
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { Matrix3, Matrix4, Vector3 } from "three";

const root = path.resolve(import.meta.dirname, "..");
const option = name => process.argv.find(argument => argument.startsWith("--" + name + "="))?.slice(name.length + 3);
const archive = option("archive") ?? "C:/Users/Yanik/codes/GraphysX";
const stockroom = option("stockroom") ?? "E:/Media/Datalake/Tech/Repos/GraphysX/StockRoom";
const backup = "Archive/bckup/BallZ2015.bckup";
const check = process.argv.includes("--check");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
async function pinned(directory, relative, expected) {
  const bytes = await fs.readFile(path.join(directory, relative));
  assert.equal(sha(bytes), expected, relative);
  return bytes.toString("latin1");
}
async function publish(relative, value) {
  const text = JSON.stringify(value) + "\n";
  const file = path.join(root, relative);
  if (check) assert.equal((await fs.readFile(file, "utf8")).replace(/\r\n/g, "\n"), text, relative);
  else await fs.writeFile(file, text);
}

const hostPins = [
  ["Actor.h", "c63ca294d39e611fd97df61d3530fb95272fca0df785e4fc806d3b65aad1f4fe"],
  ["Actor.cpp", "a803b24f6b451d9c1175160ed461f22f8f5acbf3b53907bb0633d27f948e24e7"],
  ["3DScenes.cpp", "c3c89299ea0117129972b1266bd47b4c199227bd9bdc9a1a48cfab7fb8a8a740"],
  ["Realisateur.cpp", "ccaa760522bf0caeb6517fe8d3cb85e1c2ee681e2b672d8f2761e48d6b4aa726"],
];
const [factory, actor, scene, director] = await Promise.all(hostPins.map(([file, hash]) => pinned(archive, backup + "/" + file, hash)));
assert.match(director, /clBallZScene = new CLBallZScene\(\)/);
assert.match(director, /pActiveScene->Render\(\)/);
assert.match(scene, /clActorFactory = CLActorFactory::getInstance\(\)/);
assert.match(scene, /pTVScene->RenderAll\(true\)/);
assert.match(factory, /clActorGate = new CLActor\("Gate", "c:\\\\Test\\\\Gate1\.x", cTV_3DVECTOR\(0,0,0\)\)/);
assert.match(actor, /tvActor->LoadXFile\(Path, true, true\)/);
assert.match(actor, /tvActor->PlayAnimation\(0\.005\);\s*tvActor->SetAnimationLoop\(false\)/);
assert.match(actor, /tvActor->LoadTVA\("C:\\\\Media\\\\CubX\\\\CubXScreensaver\.tva"\)/);
assert.match(actor, /tvActor->SetScale\(0\.1, 0\.1, 0\.1\);\s*tvActor->SetPosition\(20, 5, 10\)/);
assert.match(actor, /tvActor->PlayAnimation\(1\)/);
const cubxSha = "2aecb7774e672b125cab7c0a175b1e3bc01d69fb4914cb4e2ee8f074e83de18f";
assert.equal(sha(await fs.readFile(path.join(stockroom, "CubXScreensaver.tva"))), cubxSha);

const xPins = [
  ["Gate1.x", backup + "/Media/Gate1.x", "b1dae168661eea72a6c58587ee58c6d46572edd98c396f6a982735c6666cc064"],
  ["Suzanne1.DoorGate.x", backup + "/Media/Suzanne1.DoorGate.x", "ebea89b268000203904137419c7d12243fddc478c74d13a08858fa6e93f5c56e"],
  ["BonedGate.x", "BonedGate.x", "889424c7b8417f0691cade2abbc68e9bc1437f1a058210b497a1371fb94e994a"],
  ["BonedGateBody.x", "BonedGateBody.x", "48ecb4650628e339d28128afb724f07f32ddf59eb3ecbae59d890d5668e99108"],
];
const [gate, door, boned, body] = await Promise.all(xPins.map(([name, relative, hash]) =>
  pinned(relative === name ? stockroom : archive, relative, hash)));
const meshBlock = text => text.match(/Mesh \{ \/\/ GateBlock mesh([\s\S]*?)\n\s*\} \/\/ End of GateBlock mesh/)[1];
const normalized = text => text.replace(/\s+/g, "");
const geometryAndNormals = text => normalized(meshBlock(text).split(/MeshMaterialList/)[0]);
assert.ok([door, boned, body].every(text => geometryAndNormals(text) === geometryAndNormals(gate)));
assert.match(gate, /Material Material_001 \{\s*0\.006576; 0\.008375; 0\.640000/);
for (const text of [door, boned]) assert.match(text, /Material Material_002 \{\s*0\.039741; 0\.090750; 0\.640000/);
assert.doesNotMatch(body, /MeshMaterialList/);
assert.doesNotMatch(gate, /AnimTicksPerSecond/);
assert.match(door, /AnimTicksPerSecond\s*\{\s*24;/);
assert.match(boned, /AnimTicksPerSecond\s*\{\s*24;/);
assert.doesNotMatch(body, /AnimationSet/);

function animationTracks(text) {
  const tracks = {};
  for (const channel of text.matchAll(/Animation\s*\{\s*\{(\w+)\}([\s\S]*?)(?=\n  Animation\s*\{|\n\} \/\/ End of AnimationSet)/g)) {
    for (const key of channel[2].matchAll(/AnimationKey\s*\{\s*\/\/\s*(\w+)\s*\n\s*(\d+);\s*(\d+);([\s\S]*?)\n\s*\}/g)) {
      const frames = [...key[4].matchAll(/(\d+);(\d+);([^;]+);;/g)].map(row => {
        const values = row[3].split(",").map(Number);
        assert.equal(values.length, Number(row[2]));
        assert.ok(values.every(Number.isFinite));
        return [Number(row[1]), ...values];
      });
      assert.equal(frames.length, Number(key[3]));
      assert.ok(frames.every((frame, i) => frame[0] === i));
      tracks[channel[1] + "." + key[1]] = frames;
    }
  }
  return tracks;
}
const gateTracks = animationTracks(gate);
assert.deepEqual(gateTracks, animationTracks(door));
const gatePositions = gateTracks["GateBlock.Position"];
const bonedPositions = animationTracks(boned)["Armature.Position"];
assert.equal(gatePositions.length, 250);
assert.equal(bonedPositions.length, 200);
assert.ok(["Rotation", "Scale"].every(channel => new Set(gateTracks["GateBlock." + channel].map(key => key.slice(1).join(","))).size === 1));

const dllPath = "common/TV3D65.dll";
const dllSha256 = "6ff85701fda2a3bda6ef7abd8e907368e846e99546847606833f3bcd7df69463";
assert.equal(sha(await fs.readFile(path.join(archive, dllPath))), dllSha256);
const fixture = "scripts/fixtures/prototypes/ballz2015-gate-actors-tv3d.json";
const measurementDir = option("measurements-dir");
if (measurementDir) {
  assert.ok(!check, "Regenerating native measurements is a separate operation.");
  assert.equal(sha(await fs.readFile(path.join(measurementDir, "TV3D65.dll"))), dllSha256);
  const actors = [];
  for (const [name,, hash] of xPins.slice(0, 3)) {
    assert.equal(sha(await fs.readFile(path.join(measurementDir, name))), hash);
    const [header, ...rows] = (await fs.readFile(path.join(measurementDir, name + ".csv"), "utf8")).trim().split(/\r?\n/);
    const [kind, count, current, length, speed] = header.split(",");
    assert.equal(kind, "animation");
    actors.push({ name, sourceSha256: hash, count: +count, current: +current, length: +length, speed: +speed,
      samples: rows.map(row => {
        const [label, elapsed, frame, finished, ...matrix] = row.split(",");
        assert.equal(label, "sample");
        assert.equal(matrix.length, 16);
        return { elapsed: +elapsed, frame: +frame, finished: finished === "1", matrix: matrix.map(Number) };
      }) });
  }
  await publish(fixture, { schema: "graphysx.tv3d-gate-actors/v1", dllPath, dllSha256, actors });
}
const measurements = JSON.parse(await fs.readFile(path.join(root, fixture)));
assert.equal(measurements.dllSha256, dllSha256);
let maxPoseError = 0;
for (const [index, row] of measurements.actors.entries()) {
  assert.equal(row.sourceSha256, xPins[index][2]);
  const positions = index === 2 ? bonedPositions : gatePositions;
  assert.deepEqual([row.count, row.current, row.length, row.speed], [1, 0, positions.length - 1, index === 0 ? .005 : 1]);
  assert.equal(row.samples.length, 29);
  const last = positions.length - 1;
  for (const sample of row.samples) {
    const tick = Math.min(last, sample.elapsed * 24);
    if (tick < last) assert.ok(Math.abs(sample.frame - tick) < .001);
    assert.equal(sample.finished, sample.elapsed * 24 > last);
    const [, x, y, z] = positions[tick];
    const expected = [x, z, y - (index === 2 ? 1 : 0)];
    const error = Math.hypot(...sample.matrix.slice(12, 15).map((n, axis) => n - expected[axis]));
    maxPoseError = Math.max(maxPoseError, error);
    assert.ok(error < .00002);
  }
}

// DirectX text X matrices are row-vector matrices. Their row-major arrays
// are column-major in Three. The Root swaps Y/Z, then Web reflects native Z.
const matrixFor = name => new Matrix4().fromArray(gate.match(new RegExp("Frame " + name + " \\{\\s*FrameTransformMatrix \\{\\s*([\\s\\S]*?);;"))[1].split(",").map(Number));
const nativeBasis = matrixFor("Root").multiply(matrixFor("GateBlock").setPosition(0, 0, 0));
for (const row of measurements.actors) {
  for (const sample of row.samples) {
    for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) assert.ok(Math.abs(nativeBasis.elements[i] - sample.matrix[i]) < .000002);
  }
}
const basis = new Matrix4().makeScale(1, 1, -1).multiply(nativeBasis);
const normalBasis = new Matrix3().getNormalMatrix(basis);
const numeric = text => [...text.matchAll(/[-+]?(?:\d+\.\d*|\d+|\.\d+)(?:[eE][-+]?\d+)?/g)].map(match => Number(match[0]));
function geometryPart(text) {
  const values = numeric(text);
  let cursor = 0;
  const count = values[cursor++];
  const vertices = Array.from({length: count}, () => values.slice(cursor, cursor += 3));
  const faceCount = values[cursor++];
  const faces = Array.from({length: faceCount}, () => {
    const size = values[cursor++];
    return values.slice(cursor, cursor += size);
  });
  assert.equal(cursor, values.length);
  return { vertices, faces };
}
const block = meshBlock(gate);
const local = geometryPart(block.split(/\s*MeshNormals/)[0]);
const normals = geometryPart(block.match(/MeshNormals \{ \/\/ GateBlock normals([\s\S]*?)\n\s*\}/)[1]);
assert.equal(local.vertices.length, 96);
assert.equal(local.faces.length, 82);
assert.equal(normals.faces.length, local.faces.length);
const materialIndices = numeric(block.match(/MeshMaterialList \{ \/\/ GateBlock material list([\s\S]*?)\n\s*Material Material_001/)[1]);
assert.deepEqual(materialIndices, [1, 82, ...Array(82).fill(0)]);
const material = numeric(block.match(/Material Material_001 \{([\s\S]*?)\n\s*\}/)[1]);
assert.equal(material.length, 11);
const positions = [], vertexNormals = [], indices = [], corners = new Map();
for (const [faceIndex, face] of local.faces.entries()) {
  const normalIndices = normals.faces[faceIndex];
  assert.equal(face.length, normalIndices.length);
  const vertices = face.map((vertexId, i) => {
    const normalId = normalIndices[i], key = vertexId + ":" + normalId;
    if (!corners.has(key)) {
      corners.set(key, positions.length / 3);
      positions.push(...new Vector3(...local.vertices[vertexId]).applyMatrix4(basis).toArray());
      vertexNormals.push(...new Vector3(...normals.vertices[normalId]).applyMatrix3(normalBasis).normalize().toArray());
    }
    return corners.get(key);
  });
  for (let i = 1; i < vertices.length - 1; i++) {
    if (basis.determinant() > 0) indices.push(vertices[0], vertices[i], vertices[i + 1]);
    else indices.push(vertices[0], vertices[i + 1], vertices[i]);
  }
}
assert.equal(indices.length / 3, 188);
const url = "/assets/ports/ballz2015-gate1-v1.json";
await publish("public" + url, {
  source: xPins[0][1], sourceSha256: xPins[0][2],
  meshes: [{ name: "GateBlock", positions, normals: vertexNormals, indices,
    groups: [{ start: 0, count: indices.length, materialIndex: 0 }],
    materials: [{ name: "Material_001", color: material.slice(0, 4), specularPower: material[4],
      specular: material.slice(5, 8), emissive: material.slice(8, 11) }] }],
});

// Two earlier elevators are genuinely referenced by their respective hosts.
// Record why neither can establish World1's original trajectory.
const elevator2011Path = "Yanik C++ BCKUP/BallZ 2011/Elevator.cpp";
const elevator2011Sha = "14e4c1a6f3f0387cf90a08f6793461edc5bb8bdbc5e1e923dab111ee098760cc";
const elevator2011 = await pinned(archive, elevator2011Path, elevator2011Sha);
assert.match(elevator2011, /CreateSphere\(5\)/);
assert.match(elevator2011, /SetPathSpeed\(20, true\)/);
const nodes = [...elevator2011.matchAll(/coord\[\d\] = cTV_3DVECTOR\(([\d, ]+)\)/g)].map(match => match[1].split(",").map(Number));
assert.deepEqual(nodes, [[0, 20, 0], [100, 20, 0], [100, 20, 100], [0, 20, 100]]);
const sliderPath = "Archive/bckup/3DScenes.cpp";
const sliderSha = "2fb0a6388d1275c4ac545cf38a47e1086ee38bfaf6f656ea98cdea761f68e445";
const slider = await pinned(archive, sliderPath, sliderSha);
assert.match(slider, /SliderPos\(0\.0f, -10\.0f, 9\.0f\)/);
assert.match(slider, /SliderDirection\(0\.0f, 2\.0f, 3\.0f\)/);
assert.match(slider, /clElevatorfloor->Mesh->GetPosition\(\)\.z < 40/);
assert.match(slider, /"ElevatorFloor", NULL, iDamierTex, cTV_3DVECTOR\(0, -10, 9\), cTV_3DVECTOR\(10, 0\.5, 10\)/);
assert.equal(slider.split(/\r?\n/).filter(line => /World1LevelHole[12]\.TVM/.test(line) && line.trim().startsWith("//")).length, 2);
const assembly = JSON.parse(await fs.readFile(path.join(root, "src/content/world1-assembly.json")));
const elevator = assembly.parts.find(part => part.role === "elevator");
const start = elevator.bounds.min.map((value, axis) => (value + elevator.bounds.max[axis]) / 2);
const dock = [start[0], assembly.dock[1] - elevator.bounds.size[1] / 2, assembly.dock[2] - elevator.bounds.size[2] / 2];
const worldSlope = (dock[1] - start[1]) / (dock[2] - start[2]);
assert.ok(Math.abs(worldSlope - 2 / 3) > .25);

const result = {
  schema: "graphysx.ballz2015-actors/v1", host: hostPins.map(([file, sha256]) => ({ path: backup + "/" + file, sha256 })),
  source: xPins.map(([name, file, sha256]) => ({name, file, sha256})),
  gate: { url, sourceVertices: local.vertices.length, faces: local.faces.length, triangles: indices.length / 3,
    sourceClip: "Global", nativeSpeed: .005, loop: false, fps: 24, durationSeconds: 249 / 24,
    positions: gatePositions.map(([tick, x, y, z]) => [tick / 24, x, z, -y]), maxNativePoseError: maxPoseError },
  cubx: { file: "StockRoom/CubXScreensaver.tva", sha256: cubxSha, position: [20, 5, -10], scale: .1, speed: 1 },
  world1: {
    squarePath: { file: elevator2011Path, sha256: elevator2011Sha, nodes, speed: 20 },
    slider: { file: sliderPath, sha256: sliderSha, start: [0, -10, 9], dimensions: [10, .5, 10], axis: [0, 2, 3], gateZ: 40 },
    assembly: { start, dock, slope: worldSlope, sourceSha256: elevator.sha256 },
  },
};
await publish("src/content/ballz2015-actors.json", result);
console.log("Actor lineage: 96 matching local vertices, 188 triangles, 250 keys. TV3D max position error:", maxPoseError, "World1 dock slope:", worldSlope);
