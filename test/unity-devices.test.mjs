import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {build} from 'vite';
import {Euler,Matrix4,Quaternion,Vector3} from 'three';
import {validateStoredSceneDefinition} from '../server/scene-commands.mjs';
import {productAssetManifest} from '../scripts/product-assets.mjs';
const bundle=async entry=>{const result=await build({configFile:false,logLevel:'silent',build:{write:false,minify:false,lib:{entry:path.resolve(entry),formats:['es']}}});const chunk=(Array.isArray(result)?result:[result]).flatMap(r=>r.output).find(c=>c.type==='chunk');return import('data:text/javascript;base64,'+Buffer.from(chunk.code).toString('base64'));};
const {buildUnityDeviceScene,unityCamera,unityEntityId}=await bundle('src/device-lab-unity-scene.ts'),{UnityDeviceBindings}=await bundle('src/device-lab-unity-bindings.ts');
const source=JSON.parse(readFileSync('public/assets/ports/unity-device-scenes.json'));
const idle={horizontal:0,vertical:0,fire:[false,false,false],jump:false,gamepad:null};
const near=(a,b)=>{assert.equal(a.length,b.length);for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i])<1e-6,`${a} != ${b}`);};
test('two native scenes, materials and script GUIDs reproduce from 23 byte-exact source pins',async()=>{
 execFileSync(process.execPath,['scripts/vendor-unity-devices.mjs','--check'],{stdio:'pipe'});assert.equal(source.sourceFiles.length,23);assert.deepEqual(source.scenes.map(s=>[s.label,s.objects.length,s.objects.filter(o=>o.mesh).length]),[['SerialComm',6,2],['ArduinoCtrl',16,6]]);
 assert.equal(source.scenes[0].objects.find(o=>o.name==='ArduinoComm').scripts[0].fields.ComPort,'COM5');
 const cube=source.scenes[0].objects.find(o=>o.name==='Cube');assert.deepEqual(Object.values(cube.scripts.find(s=>s.name==='commandOnClick').fields),['16','129','0','0']);
 const comm=source.scenes[1].objects.find(o=>o.name==='CommCheck').scripts[0];for(const n of ['middle','left','right','claw'])assert.equal(comm.fields[n],'-1');assert.equal(comm.fields.comPort,'COM7');
 const {files}=await productAssetManifest();assert.ok(files.includes('/assets/ports/unity-device-scenes.json'));assert.ok(source.adapted.some(s=>s.includes('zero scale')));
 const ledger=JSON.parse(readFileSync('docs/revival-status.json')).experiences.find(e=>e.id==='device-lab').nativeCompositions;assert.equal(ledger.sourceFilesHashed,23);assert.deepEqual(ledger.views.map(s=>[s.id,s.gameObjects,s.primitiveMeshes]),source.scenes.map(s=>[s.key,s.objects.length,s.objects.filter(o=>o.mesh).length]));assert.ok(readFileSync(ledger.evidence).length>0);assert.ok(readFileSync(ledger.implementation).length>0);
});
test('ordinary v2 documents retain every native identity, hierarchy and reflected quaternion, including off-origin children',()=>{
 for(const s of source.scenes){const doc=buildUnityDeviceScene(source,s.key);assert.doesNotThrow(()=>validateStoredSceneDefinition(doc));assert.equal(doc.entities.filter(e=>e.tags.includes('unity-reference')||e.tags.includes('unity-mesh')).length,s.objects.length);assert.equal(doc.entities.some(e=>e.physics),false);
  const matrices=new Map();const world=o=>{if(matrices.has(o.id))return matrices.get(o.id);const t=o.transform,q=new Quaternion(...t.quaternion).normalize(),m=new Matrix4().compose(new Vector3(...t.position),q,new Vector3(...t.scale));if(t.parentId)m.premultiply(world(s.objects.find(p=>p.id===t.parentId)));matrices.set(o.id,m);return m;};
  const current=new Map();const reflected=o=>{const e=doc.entities.find(e=>e.id===unityEntityId(s.key,o.id));assert.equal(e.parentId,o.transform.parentId?unityEntityId(s.key,o.transform.parentId):undefined);const t=e.transform,m=new Matrix4().compose(new Vector3(...t.position),new Quaternion().setFromEuler(new Euler(...t.rotationDegrees.map(v=>v*Math.PI/180))),new Vector3(...t.scale));if(o.transform.parentId)m.premultiply(current.get(o.transform.parentId)??reflected(s.objects.find(p=>p.id===o.transform.parentId)));current.set(o.id,m);return m;};
  const flip=new Matrix4().makeScale(1,1,-1);for(const o of s.objects.filter(o=>!o.transform.rect))near(reflected(o).elements,flip.clone().multiply(world(o)).multiply(flip).elements);
  const camera=unityCamera(s),native=s.objects.find(o=>o.camera);near(camera.position.toArray(),[native.transform.position[0],native.transform.position[1],-native.transform.position[2]]);const f=new Vector3(0,0,1).applyQuaternion(new Quaternion(...native.transform.quaternion).normalize());near(camera.forward.toArray(),[f.x,f.y,-f.z]);assert.equal(camera.fov,60);assert.equal(camera.near,.3);assert.equal(camera.far,1000);
 }
 const serial=buildUnityDeviceScene(source,'serialcomm'),cube=serial.entities.find(e=>e.label==='Cube');assert.equal(cube.parentId,'unity-serialcomm-1341258059');near(cube.transform.position,[-1.11,-1.513,-3.35]);const sphere=serial.entities.find(e=>e.label==='Sphere');assert.equal(sphere.material.color,'#ff0000');assert.equal(sphere.material.emissive,'#ff0000');
});
test('bindings retain native held-button visibility, joystick displacement and click/connection colors without rewriting edits',()=>{
 for(const s of source.scenes){const doc=buildUnityDeviceScene(source,s.key),entities=doc.entities,b=new UnityDeviceBindings(s,entities),history=new Set();const apply=(input=idle,connected=false,clicked=null)=>{const commands=b.commands(entities,input,connected,clicked,history);for(const c of commands){const e=entities.find(e=>e.id===c.id);for(const [k,v]of Object.entries(c.patch))e[k]=v&&typeof v==='object'&&!Array.isArray(v)?{...e[k],...v}:v;}return commands;};apply();assert.equal(apply().length,0,'idle must not create a transaction each frame');
  if(s.key==='serialcomm'){const cube=entities.find(e=>e.label==='Cube'),sphere=entities.find(e=>e.label==='Sphere');assert.equal(sphere.material.color,'#ff0000');apply(idle,true);assert.equal(sphere.material.color,'#00ff00');history.add(cube.id);apply(idle,true,cube.id);assert.equal(cube.material.color,'#0000ff');apply();assert.equal(cube.material.color,'#ff0000');cube.material.color='#123456';apply(idle,false,cube.id);assert.equal(cube.material.color,'#123456');assert.ok(b.state().some(x=>x.id===cube.id&&x.released));}
  else{const joystick=entities.find(e=>e.label==='Sphere'),start=[...joystick.transform.position];apply({...idle,horizontal:.65,vertical:-.4,fire:[true,true,true],jump:true});near(joystick.transform.position,[start[0]+.65,start[1]-.4,start[2]]);for(const e of entities.filter(e=>e.type==='box'))assert.equal(e.visible,true);apply();near(joystick.transform.position,start);for(const e of entities.filter(e=>e.type==='box'))assert.equal(e.visible,false);joystick.transform.position=[7,8,9];joystick.material.color='#123456';const cube=entities.find(e=>e.label==='Cube');cube.visible=true;apply({...idle,horizontal:1});near(joystick.transform.position,[7,8,9]);assert.equal(joystick.material.color,'#123456');assert.equal(cube.visible,true);assert.equal(b.state().filter(x=>x.released).length,2);}
 }
});
