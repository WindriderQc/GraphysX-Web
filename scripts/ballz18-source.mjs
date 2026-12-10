import assert from 'node:assert/strict';
import {Matrix4,Quaternion,Vector3} from 'three';
export function unityBlocks(text){
 assert.ok(typeof text==='string'&&text.length<4_000_000&&text.startsWith('%YAML'));
 return [...text.matchAll(/^--- !u!(\d+) &(-?\d+)(?: stripped)?\r?\n([\s\S]*?)(?=^--- !u!|$(?![\s\S]))/gm)].map(m=>({type:Number(m[1]),id:m[2],body:m[3]}));
}
const escaped=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export const unityField=(body,key)=>body.match(new RegExp('^\\s*'+escaped(key)+': ([^\\r\\n]*)','m'))?.[1]?.trim();
export function unityVector(body,key,axes=['x','y','z']){const value=unityField(body,key);assert.ok(value,'Missing Unity vector '+key);const values=Object.fromEntries([...value.matchAll(/([xyzw]): ([-+\d.eE]+)/g)].map(m=>[m[1],Number(m[2])]));const result=axes.map(a=>values[a]);assert.ok(result.every(Number.isFinite),key);return result;}
export function unityObjects(blocks){return blocks.filter(b=>b.type===1).filter(b=>unityField(b.body,'m_Name')).map(b=>({id:b.id,name:unityField(b.body,'m_Name'),active:unityField(b.body,'m_IsActive')==='1',components:[...b.body.matchAll(/component: \{fileID: (-?\d+)\}/g)].map(m=>blocks.find(b=>b.id===m[1])).filter(Boolean)}));}
export function unityInstanceOverrides(blocks){return blocks.filter(b=>b.type===1001).map(b=>({id:b.id,guid:b.body.match(/m_SourcePrefab:.*guid: (\w+)/)?.[1],modifications:[...b.body.matchAll(/- target: \{fileID: (-?\d+), guid: (\w+),\s*type: \d+\}\s*propertyPath: ([^\r\n]+)\s*value:([^\r\n]*)\s*objectReference: \{([^}]+)\}/g)].map(m=>({target:m[1],guid:m[2],property:m[3],value:m[4].trim(),reference:m[5]}))}));}
export function unityPose(object){const component=object.components.find(c=>c.type===4);assert.ok(component,'No transform: '+object.name);assert.equal(unityField(component.body,'m_Father'),'{fileID: 0}','Only root Unity poses are projected directly');return {position:unityVector(component.body,'m_LocalPosition'),rotation:unityVector(component.body,'m_LocalRotation',['x','y','z','w']),scale:unityVector(component.body,'m_LocalScale')};}
export function unityBallPrefab(text,meta,instances){
 const blocks=unityBlocks(text),root=blocks.find(b=>b.type===4&&unityField(b.body,'m_Father')==='{fileID: 0}'),rigid=blocks.find(b=>b.type===54),sphere=blocks.find(b=>b.type===135),controller=blocks.find(b=>b.type===114&&unityField(b.body,'m_MovePower'));
 assert.ok(root&&rigid&&sphere&&controller);const guid=meta.match(/^guid: (\w+)/m)[1],instance=instances.find(i=>i.guid===guid);assert.ok(instance);
 const rigidObject=unityField(rigid.body,'m_GameObject'),body=blocks.find(b=>b.type===4&&unityField(b.body,'m_GameObject')===rigidObject);assert.ok(body);
 const local=(transform,overridden)=>{
  const position=unityVector(transform.body,'m_LocalPosition'),rotation=unityVector(transform.body,'m_LocalRotation',['x','y','z','w']),scale=unityVector(transform.body,'m_LocalScale');
  if(overridden)for(const m of instance.modifications.filter(m=>m.target===transform.id)){const match=m.property.match(/^m_Local(Position|Rotation|Scale)\.([xyzw])$/);if(match)({Position:position,Rotation:rotation,Scale:scale})[match[1]]['xyzw'.indexOf(match[2])]=Number(m.value);}
  return new Matrix4().compose(new Vector3(...position),new Quaternion(...rotation),new Vector3(...scale));
 };
 const bodyPosition=overridden=>{let current=body,matrix=local(current,overridden),depth=0;while(unityField(current.body,'m_Father')!=='{fileID: 0}'){const id=unityField(current.body,'m_Father').match(/fileID: (-?\d+)/)[1];current=blocks.find(b=>b.type===4&&b.id===id);assert.ok(current&&++depth<16,'Invalid prefab ancestry');matrix.premultiply(local(current,overridden));}return new Vector3().setFromMatrixPosition(matrix).toArray();};
 const prefabStart=bodyPosition(false),unityStart=bodyPosition(true),containerStart=unityVector(root.body,'m_LocalPosition');
 const cageObject=blocks.find(b=>b.type===1&&unityField(b.body,'m_Name')==='SphereCageBase'),cage=cageObject&&blocks.find(b=>b.type===4&&unityField(b.body,'m_GameObject')==='{fileID: '+cageObject.id+'}');
 const cap=instance.modifications.find(m=>m.property==='m_MaxAngularVelocity');
 return {guid,prefabStart,unityStart,containerStart,...(cage?{cagePose:{position:unityVector(cage.body,'m_LocalPosition'),rotation:unityVector(cage.body,'m_LocalRotation',['x','y','z','w']),scale:unityVector(cage.body,'m_LocalScale')}}:{}),radius:Number(unityField(sphere.body,'m_Radius')),mass:Number(unityField(rigid.body,'m_Mass')),linearDamping:Number(unityField(rigid.body,'m_Drag')),angularDamping:Number(unityField(rigid.body,'m_AngularDrag')),torque:Number(unityField(controller.body,'m_MovePower')),angularSpeedCap:Number(cap?.value??unityField(controller.body,'m_MaxAngularVelocity')),prefabAngularSpeedCap:Number(unityField(controller.body,'m_MaxAngularVelocity')),jumpImpulse:Number(unityField(controller.body,'m_JumpPower'))};
}
