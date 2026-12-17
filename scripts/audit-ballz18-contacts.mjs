// Follow the serialized bindings, including the stripped GameObject in the imported Blender instance.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import assert from "node:assert/strict";
import { unityBlocks, unityField, unityInstanceOverrides, unityObjects } from "./ballz18-source.mjs";

const root = process.argv[2] ?? "E:/Media/Datalake/bckup/Unity Projects/BallZ18";
const manifest = JSON.parse(readFileSync(new URL("../public/assets/ports/archive-ballz18.json",import.meta.url)));
const extra = JSON.parse(readFileSync(new URL("../test/fixtures/ballz18/contact-sources.json",import.meta.url)));
const hashes = {...Object.fromEntries(manifest.originals.map(o=>[o.file,o.sha256])),...extra};
const read = file => readFileSync(path.join(root,file));
for (const [file,digest] of Object.entries(hashes)) {
  assert.equal(createHash("sha256").update(read(file)).digest("hex"),digest,file);
}
const text = file => read(file).toString();
const field = (object,key) => unityField(object.body,key);
const guid = file => unityField(text(file+".meta"),"guid");
const scene = unityBlocks(text("Assets/!Scenes/Level01.unity"));
const instances = unityInstanceOverrides(scene);
const track = "Assets/Mesh/L1_floor.blend";
const materials = "Assets/Standard Assets/PhysicsMaterials/";
const wood = materials+"Wood.physicmaterial", rubber = materials+"Rubber.physicmaterial";
const settings = text("ProjectSettings/DynamicsManager.asset");
const number = (source,key) => Number(unityField(source,key));
assert.equal(number(text("ProjectSettings/TimeManager.asset"),"Fixed Timestep"),.02);
assert.deepEqual(["m_BounceThreshold","m_SleepThreshold","m_DefaultContactOffset","m_DefaultSolverIterations",
  "m_DefaultSolverVelocityIterations","m_EnablePCM","m_AutoSimulation"].map(k=>number(settings,k)),[2,.005,.01,6,1,1,1]);
const matrix = Buffer.from(unityField(settings,"m_LayerCollisionMatrix"),"hex");
assert.equal(matrix.readUInt32LE(0) & (1<<9),0);
assert.ok(matrix.readUInt32LE(0) & (1<<8));
assert.match(text("ProjectSettings/TagManager.asset"),/layers:\s*\n(?: *-.*\n){8}  - Ground\r?\n  - MouseSensor/);
for (const [file,values] of [[wood,[.449999988,.449999988,0,0,0]],[rubber,[1,1,.5,3,0]]]) {
  assert.deepEqual(["dynamicFriction","staticFriction","bounciness","frictionCombine","bounceCombine"]
    .map(k=>number(text(file),k)),values);
}
const material = file => "{fileID: 13400000, guid: "+guid(file)+", type: 2}";
const meshes = scene.filter(b=>b.type===64);
assert.equal(meshes.length,1);
const [mesh] = meshes;
assert.equal(field(mesh,"m_GameObject"),"{fileID: 1077327807}");
assert.equal(field(mesh,"m_Mesh"),"{fileID: 4300012, guid: "+guid(track)+", type: 3}");
assert.equal(field(mesh,"m_Material"),material(wood));
assert.equal(field(mesh,"m_Enabled"),"1");
assert.equal(field(mesh,"m_IsTrigger"),"0");
assert.equal(number(text(track+".meta"),"addColliders"),0);
assert.equal(unityField(text(track+".meta"),"4300012"),"Cube");
assert.ok(instances.find(i=>i.guid===guid(track)).modifications.some(m=>
  m.target==="100000" && m.property==="m_Layer" && m.value==="8"));
const boxes = unityObjects(scene).flatMap(o=>o.components.filter(c=>c.type===65).map(c=>
  [o.name,o.active,field(c,"m_IsTrigger"),field(c,"m_Material")]));
assert.deepEqual(boxes,[
  ["Cube",true,"0","{fileID: 0}"],["TargetMarker",true,"1","{fileID: 0}"],
  ["LapCompleteTrigger",false,"1","{fileID: 0}"],["HalfLapTrigger",true,"1","{fileID: 0}"],
]);
for (const [name,controller] of [["BallZ","Ctrler"],["BallAI","CtrlerAI_Ball"]]) {
  const prefab = "Assets/Prefabs/BallZ/"+name+".prefab";
  const blocks = unityBlocks(text(prefab));
  const sphere = blocks.find(b=>b.type===135), rigid = blocks.find(b=>b.type===54);
  const script = blocks.find(b=>b.type===114 && field(b,"m_Script")?.includes(guid("Assets/Scripts/"+controller+".cs")));
  for (const component of [script,sphere]) {
    assert.equal(field(component,"m_GameObject"),field(rigid,"m_GameObject"));
    assert.equal(field(component,"m_Enabled"),"1");
  }
  assert.equal(field(sphere,"m_Material"),material(rubber));
  assert.equal(field(script,"m_UseTorque"),"1");
  assert.deepEqual(["m_UseGravity","m_IsKinematic","m_Interpolate","m_Constraints","m_CollisionDetection"]
    .map(k=>number(rigid.body,k)),[1,0,0,0,0]);
  const instance = instances.find(i=>i.guid===guid(prefab));
  assert.ok(!instance.modifications.some(m=>[sphere.id,rigid.id].includes(m.target)));
}
console.log(JSON.stringify({originals:manifest.originals.length,additional:Object.keys(extra).length,meshes:meshes.length,boxes:boxes.length}));
