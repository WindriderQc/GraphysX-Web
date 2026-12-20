import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { importBrowserModule } from "./support/import-browser-module.mjs";
import { validateStoredSceneDefinition, applyCommands } from "../server/scene-commands.mjs";

const {buildWorkshop,cubxTakes,actorEntities,cubxLettering,hasAttachment,replacePart,workshopCopy,RIG,LINE} =
  await importBrowserModule(new URL("../src/cubx-workshop-scene.ts",import.meta.url));
const data=JSON.parse(readFileSync(new URL("../public/assets/ports/archive-cubx-atmel.json",import.meta.url)));
const takes=cubxTakes(data);
const letters=cubxLettering("CubX. 2003","#ffffaa",1);

test("each of the sixteen complete CubX TVA hierarchies survives both Studio modes",()=>{
  assert.equal(takes.length,16);
  assert.equal(takes.filter(t=>t.study).length,8);
  for(const take of takes){
    const scene=buildWorkshop(take,letters);
    validateStoredSceneDefinition(scene);
    const pose=workshopCopy(scene,take.frames/take.fps,false), loop=workshopCopy(scene,0,true);
    validateStoredSceneDefinition(pose); validateStoredSceneDefinition(loop);
    assert.equal(pose.entities.filter(e=>e.type==="mesh").length,take.actor.meshes.length);
    assert.equal(pose.entities.filter(e=>e.behaviors?.length).length,0);
    assert.equal(loop.entities.filter(e=>e.behaviors?.[0].loop).length,take.actor.tracks.length);
    for(const track of take.actor.tracks){
      const entity=pose.entities.find(e=>e.id==="cubx-joint-"+track.nodeId);
      const [frame,x,y,z,w]=track.rotations.at(-1);
      assert.ok(frame<=take.frames);
      const rotation=new Quaternion().setFromEuler(new Euler(...entity.transform.rotationDegrees.map(v=>v*Math.PI/180)));
      assert.ok(Math.abs(rotation.dot(new Quaternion(x,y,-z,w).normalize()))>.99999,take.name);
    }
    const start=workshopCopy(scene,0,false), reflection=new Matrix4().makeScale(1,1,-1);
    for(const node of take.actor.nodes){
      const tr=start.entities.find(e=>e.id==="cubx-joint-"+node.id).transform;
      const matrix=new Matrix4().compose(new Vector3(...tr.position),new Quaternion().setFromEuler(new Euler(...tr.rotationDegrees.map(n=>n*Math.PI/180))),new Vector3(...tr.scale));
      const expected=reflection.clone().multiply(new Matrix4().fromArray(node.localMatrix)).multiply(reflection);
      assert.ok(matrix.elements.every((n,i)=>Math.abs(n-expected.elements[i])<.001),take.name+" node "+node.id);
    }
  }
});

test("WriteString advances blanks, pairs cases, offsets the point and supports all 36 models",()=>{
  const line=cubxLettering("b ?B.","#998877",1);
  assert.equal(line.length,4);
  assert.equal(line[1].transform.position[1],0);
  const raw=cubxLettering("RR","#112233",1,true);
  assert.equal(raw[2].transform.position[0]-raw[1].transform.position[0],55);
  assert.ok(raw[1].transform.position[1]>190);
  assert.equal(line[1].asset.id,line[2].asset.id);
  assert.equal(line[2].transform.position[0]-line[1].transform.position[0],165);
  assert.deepEqual(line[3].transform.position,[110,-20,0]);
  assert.equal(line[3].geometry.radius,10);
  assert.throws(()=>cubxLettering("a".repeat(51),"#ffffff",1));
  const all=cubxLettering("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789","#102030",2);
  assert.equal(all.length,37);
  validateStoredSceneDefinition(buildWorkshop(takes[0],all));
});

test("one replacement retains text, another retains actor and both retain Studio additions",()=>{
  const scene=buildWorkshop(takes[0],letters);
  scene.entities.push({id:"my-edit",type:"box"});
  const next=applyCommands(scene,replacePart(RIG,actorEntities(takes.at(-1)))).definition;
  assert.ok(next.entities.some(e=>e.id===LINE));
  const last=applyCommands(next,replacePart(LINE,cubxLettering("New","#55bb99",1))).definition;
  assert.ok(last.entities.some(e=>e.id==="my-edit"));
  assert.equal(last.entities.find(e=>e.id===RIG).label,takes.at(-1).name);
  assert.throws(()=>workshopCopy({...scene,id:"foreign"},1,false));
  assert.equal(hasAttachment(scene,RIG),false);
  scene.entities.push({id:"custom",parentId:"cubx-piece-1",type:"box"});
  assert.equal(hasAttachment(scene,RIG),true);
  assert.equal(hasAttachment(scene,LINE),false);
});
