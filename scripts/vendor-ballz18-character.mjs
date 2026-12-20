import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

const archive = process.argv.find(arg => arg.startsWith("--archive="))?.slice(10)
  ?? "E:/Media/Datalake/bckup/Unity Projects/BallZ18";
const check = process.argv.includes("--check");
const family = "Assets/Standard Assets/Characters/ThirdPersonCharacter/";
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const sources = {};
function original(relative) {
  const bytes = readFileSync(path.join(archive, relative));
  sources[relative] = hash(bytes);
  return bytes;
}
function write(file, bytes) {
  if (check && file.endsWith(".json")) assert.equal(readFileSync(file, "utf8").replace(/\r\n/g, "\n"), bytes.toString("utf8"), file);
  else if (check) assert.deepEqual(readFileSync(file), bytes, file);
  else writeFileSync(file, bytes);
}

// The FBX inputs contain external texture references. The original Unity
// material and image GUIDs determine the maps embedded in the output below.
globalThis.window = { innerWidth: 1, innerHeight: 1, URL };
const manager = new THREE.LoadingManager();
manager.addHandler(/.*/, {
  path: "", setPath(value) { this.path = value; return this; },
  load(name) { const texture = new THREE.Texture(); texture.name = name; return texture; },
});
function fbx(name) {
  const bytes = original(family + name);
  const root = new FBXLoader(manager).parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
  root.updateMatrixWorld(true);
  return root;
}

function avatar(name) {
  const metadata = original(family + name + ".meta").toString("utf8");
  const human = new Map([...metadata.matchAll(/- boneName: ([^\r\n]+)\r?\n\s+humanName: ([^\r\n]+)/g)]
    .map(match => [match[2].trim(), match[1].trim()]));
  const skeleton = metadata.slice(metadata.indexOf("    skeleton:"));
  assert.ok(human.size >= 20 && skeleton.length);
  const rotations = new Map();
  for (const match of skeleton.matchAll(/- name: ([^\r\n]+)\r?\n(?:\s+parentName: [^\r\n]*\r?\n)?\s+position: \{[^\r\n]+\}\r?\n\s+rotation: \{x: ([^,]+), y: ([^,]+), z: ([^,]+), w: ([^}]+)\}/g)) {
    const [x, y, z, w] = match.slice(2).map(Number);
    // Unity's imported skeleton reflects X relative to the FBX data.
    rotations.set(match[1].trim(), new THREE.Quaternion(x, -y, -z, w).normalize());
  }
  return { metadata, human, rotations };
}

const model = fbx("Models/Ethan.fbx"), targetAvatar = avatar("Models/Ethan.fbx");
const targetBones = [];
model.traverse(object => { if (object.isBone) targetBones.push(object); });
// FBXLoader creates extra skin-joint children for the glasses/body clusters
// that share facial nodes. Preserve their own bind transforms and give those
// auxiliary joints unique names before constructing animation tracks.
const names = new Set();
for (const bone of targetBones) {
  const originalName = bone.name;
  let suffix = 1;
  while (names.has(bone.name)) bone.name = originalName + "_skin" + suffix++;
  names.add(bone.name);
}
const targetRest = new Map(targetBones.map(bone => [bone.name, {
  local: bone.quaternion.clone(), position: bone.position.clone(), world: bone.getWorldQuaternion(new THREE.Quaternion()),
  worldPosition: bone.getWorldPosition(new THREE.Vector3()),
}]));
const bounds = new THREE.Box3().setFromObject(model);
const height = bounds.max.y - bounds.min.y;
assert.ok(height > 150 && height < 165);
const materialText = original(family + "Materials/EthanGrey.mat").toString("utf8");
const color = Number(materialText.match(/_Color: \{r: ([^,]+)/)?.[1]);
const gloss = Number(materialText.match(/- _Glossiness: ([^\r\n]+)/)?.[1]);
assert.ok(Number.isFinite(color) && Number.isFinite(gloss));
const material = new THREE.MeshStandardMaterial({
  name: "EthanGrey", color: new THREE.Color(color, color, color), roughness: 1 - gloss, metalness: 0,
});
model.traverse(object => {
  if (!object.isMesh) return;
  assert.ok(object.isSkinnedMesh, object.name);
  object.material = material;
  // GLB images retain their original byte orientation; glTF UVs use the
  // image's upper-left origin.
  const uv = object.geometry.getAttribute("uv");
  assert.ok(uv);
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
});
const targetByName = new Map(targetBones.map(bone => [bone.name, bone]));

// Retarget the selected Unity clip ranges by the serialized humanoid bone
// names. Convert world-space motion relative to the source avatar rest
// pose into the corresponding Ethan rest pose, keeping Ethan's own limb
// lengths and removing root translation for navigation.
function retarget(file, name) {
  const source = fbx(file), sourceAvatar = avatar(file);
  const clip = source.animations[0];
  assert.ok(clip && sourceAvatar.human.has("Hips"));
  const first = Number(sourceAvatar.metadata.match(/firstFrame: ([^\r\n]+)/)?.[1]) / 30;
  const last = Number(sourceAvatar.metadata.match(/lastFrame: ([^\r\n]+)/)?.[1]) / 30;
  assert.ok(first >= 0 && last > first && last <= clip.duration);
  const sourceBones = new Map();
  source.traverse(bone => { if (bone.isBone) sourceBones.set(bone.name, bone); });
  const sourceReference = new Map();
  function reference(bone) {
    if (!bone?.isBone) return new THREE.Quaternion();
    if (!sourceReference.has(bone.name)) {
      const local = sourceAvatar.rotations.get(bone.name);
      assert.ok(local, "Missing source reference " + bone.name);
      sourceReference.set(bone.name, reference(bone.parent).multiply(local));
    }
    return sourceReference.get(bone.name).clone();
  }
  const pairs = new Map();
  for (const [humanName, targetName] of targetAvatar.human) {
    const target = targetByName.get(targetName), originalBone = sourceBones.get(sourceAvatar.human.get(humanName));
    if (target && originalBone) pairs.set(targetName, { original: originalBone, reference: reference(originalBone).invert() });
  }
  assert.ok(pairs.size >= 20, "Missing humanoid rig mappings");
  // Resolve the limb axes explicitly, since the two FBX rigs use different
  // local bone orientations in their humanoid reference poses.
  for (const side of ["Left", "Right"]) {
    for (const [part, end] of [["Shoulder", "UpperArm"], ["UpperArm", "LowerArm"], ["LowerArm", "Hand"]]) {
      const name = targetAvatar.human.get(side + part), child = targetAvatar.human.get(side + end);
      const pair = pairs.get(name), next = pairs.get(child);
      if (!pair || !next) continue;
      const rest = targetRest.get(name);
      pair.end = next.original;
      pair.axis = targetRest.get(child).worldPosition.clone().sub(rest.worldPosition)
        .applyQuaternion(rest.world.clone().invert()).normalize();
    }
  }
  const mixer = new THREE.AnimationMixer(source);
  mixer.clipAction(clip).play();
  mixer.setTime(first);
  source.updateMatrixWorld(true);
  const hips = sourceBones.get(sourceAvatar.human.get("Hips"));
  const targetHip = targetByName.get(targetAvatar.human.get("Hips"));
  const hipRest = targetRest.get(targetHip.name);
  const startHeight = hips.getWorldPosition(new THREE.Vector3()).y;
  const sourceHipRest = reference(hips).invert();
  const initialForward = new THREE.Vector3(0, 0, 1)
    .applyQuaternion(hips.getWorldQuaternion(new THREE.Quaternion()).multiply(sourceHipRest));
  const heading = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(initialForward.x, initialForward.z));
  const frames = Math.round((last - first) * 30) + 1;
  const duration = last - first;
  const times = Array.from({ length: frames }, (_, i) => duration * i / (frames - 1));
  const samples = new Map([...pairs.keys()].map(key => [key, []]));
  const positions = [];
  for (const time of times) {
    mixer.setTime(first + time);
    source.updateMatrixWorld(true);
    for (const bone of targetBones) {
      const rest = targetRest.get(bone.name);
      bone.position.copy(rest.position);
      if (bone === targetHip) {
        bone.position.y += (hips.getWorldPosition(new THREE.Vector3()).y - startHeight) * .8;
      }
      const pair = pairs.get(bone.name);
      if (pair) {
        const desired = heading.clone().multiply(pair.original.getWorldQuaternion(new THREE.Quaternion()))
          .multiply(pair.reference).multiply(rest.world);
        if (pair.end) {
          const direction = pair.end.getWorldPosition(new THREE.Vector3()).sub(pair.original.getWorldPosition(new THREE.Vector3()))
            .applyQuaternion(heading).normalize();
          desired.premultiply(new THREE.Quaternion().setFromUnitVectors(pair.axis.clone().applyQuaternion(desired), direction));
        }
        bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(desired)).normalize();
        samples.get(bone.name).push(...bone.quaternion.toArray());
      } else {
        bone.quaternion.copy(rest.local);
      }
      bone.updateMatrixWorld(true);
    }
    // The Unity importer keeps the feet at ground height for these clips.
    const toes = ["LeftToes", "RightToes"].map(name => targetByName.get(targetAvatar.human.get(name)));
    if (toes.every(Boolean)) {
      const footHeight = Math.min(...toes.map(bone => bone.getWorldPosition(new THREE.Vector3()).y));
      targetHip.position.y += 2.5 - footHeight;
    }
    positions.push(...targetHip.position.toArray());
  }
  for (const bone of targetBones) {
    const rest = targetRest.get(bone.name);
    bone.position.copy(rest.position);
    bone.quaternion.copy(rest.local);
  }
  model.updateMatrixWorld(true);
  mixer.stopAllAction();
  const tracks = [...samples].map(([key, values]) => new THREE.QuaternionKeyframeTrack(key + ".quaternion", times, values));
  tracks.push(new THREE.VectorKeyframeTrack(targetHip.name + ".position", times, positions));
  return { animation: new THREE.AnimationClip(name, duration, tracks), firstFrame: first * 30, lastFrame: last * 30, bones: pairs.size };
}
const clips = [retarget("Animation/HumanoidIdle.fbx", "Idle"), retarget("Animation/HumanoidWalk.fbx", "Walk")];
model.scale.setScalar(.01); // FBX centimetres to Unity metres.
model.updateMatrixWorld(true);

// The exporter uses the browser FileReader API to assemble its binary GLB.
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }, error => this.onerror?.(error));
  }
};
const data = Buffer.from(await new GLTFExporter().parseAsync(model, {
  binary: true, animations: clips.map(clip => clip.animation), onlyVisible: false,
}));
assert.equal(data.readUInt32LE(0), 0x46546c67);
const jsonLength = data.readUInt32LE(12);
const document = JSON.parse(data.toString("utf8", 20, 20 + jsonLength));
const initialBin = data.subarray(28 + jsonLength);
const pieces = [initialBin];
let size = initialBin.length;
document.images = [];
document.textures = [];
document.samplers = [{ wrapS: 10497, wrapT: 10497 }];
const maps = [
  ["ethan.jpg", "image/jpeg"],
  ["EthanNormals.png", "image/png"],
  ["EthanOcclusion.png", "image/png"],
];
for (const [name, mimeType] of maps) {
  const bytes = original(family + "Textures/" + name);
  const view = document.bufferViews.length;
  document.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.length });
  document.images.push({ name, mimeType, bufferView: view });
  document.textures.push({ source: document.images.length - 1, sampler: 0 });
  const padding = Buffer.alloc((4 - bytes.length % 4) % 4);
  pieces.push(bytes, padding);
  size += bytes.length + padding.length;
}
for (const mat of document.materials) {
  mat.pbrMetallicRoughness.baseColorTexture = { index: 0 };
  mat.normalTexture = { index: 1 };
  mat.occlusionTexture = { index: 2 };
}
document.buffers[0].byteLength = size;
const json = Buffer.from(JSON.stringify(document));
const jsonPad = Buffer.alloc((4 - json.length % 4) % 4, 0x20);
const jsonHeader = Buffer.alloc(8), binHeader = Buffer.alloc(8), header = Buffer.alloc(12);
jsonHeader.writeUInt32LE(json.length + jsonPad.length);
jsonHeader.writeUInt32LE(0x4e4f534a, 4);
binHeader.writeUInt32LE(size);
binHeader.writeUInt32LE(0x004e4942, 4);
header.writeUInt32LE(0x46546c67); header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + json.length + jsonPad.length + 8 + size, 8);
const result = Buffer.concat([header, jsonHeader, json, jsonPad, binHeader, ...pieces]);
assert.equal(result.length, header.readUInt32LE(8));
write("public/assets/ports/ballz18/ethan.glb", result);
const witness = {
  schema: "graphysx.ballz18-character-model/v1",
  asset: "/assets/ports/ballz18/ethan.glb", sha256: hash(result),
  height: height / 100, meshCount: document.meshes.length, skins: document.skins.length,
  clips: clips.map(({ animation, firstFrame, lastFrame, bones }) => ({ name: animation.name, duration: animation.duration, firstFrame, lastFrame, bones })),
  sources,
};
write("src/content/ballz18-character-model.json", Buffer.from(JSON.stringify(witness, null, 2) + "\n"));
console.log(JSON.stringify({ ...witness, sources: Object.keys(sources).length }));
