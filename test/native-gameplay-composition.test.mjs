import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {after} from 'node:test';
import {build} from 'vite';
import {validateStoredSceneDefinition} from '../server/scene-commands.mjs';
const out=await fs.mkdtemp(path.join(tmpdir(),'graphysx-native-gameplay-contract-'));
await build({configFile:false,publicDir:false,logLevel:'silent',ssr:{noExternal:true},build:{ssr:true,outDir:out,minify:false,rollupOptions:{input:{contract:'test/fixtures/native-gameplay-contract-entry.ts'},output:{format:'es',entryFileNames:'[name].mjs'}}}});
const {composeNativeGame,parseLevelAscii,AgentWorldRuntime,createAgentWorldApi}=await import(pathToFileURL(path.join(out,'contract.mjs')).href);
after(async()=>{const relative=path.relative(path.resolve(tmpdir()),path.resolve(out));assert.ok(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative)&&path.basename(out).startsWith('graphysx-native-gameplay-contract-'));await fs.rm(out,{recursive:true,force:true});});
const source=JSON.parse(await fs.readFile('public/assets/ports/native-gameplay-v1.json')),unity=JSON.parse(await fs.readFile('public/assets/ports/archive-ballz18.json'));
function compose(id){const runtime=new AgentWorldRuntime({schema:'graphysx.agent-world/v2',id:'source-contract',label:'Source contract',entities:[]}),base=createAgentWorldApi(runtime),api=new Proxy(base,{get(target,key){if(key==='levels')throw Error('Native selection must not access personal level storage');return target[key];}});try{composeNativeGame(api,source,source.profiles.find(p=>p.id===id),unity);return api.exportDocument();}finally{runtime.dispose();}}
test('every native composition passes the real persisted-scene validator without personal level storage',()=>{
 for(const p of source.profiles){const d=compose(p.id);assert.equal(d.id,'native-gameplay-'+p.id);assert.equal(d.rules.presentation.sourceId,p.id);assert.equal(d.rules.laps,undefined);assert.equal(d.rules.timer,undefined);assert.doesNotThrow(()=>validateStoredSceneDefinition(d));}
});
test('source lap zones use the original rotated-box AABB, not thin oriented gates',async()=>{
 for(const id of ['scene3d-suzanne1','scene3d-suzanne2']){const d=compose(id),original=JSON.parse(await fs.readFile('src/content/'+(id.endsWith('1')?'suzanne1':'suzanne2')+'-ascii-scene.json')),g=original.sceneDefaults.gates;
  for(const [name,a,b]of [['half',g.halfStart,g.halfEnd],['finish',g.finishStart,g.finishEnd]]){
   const e=d.entities.find(e=>e.id==='native-'+name+'-zone'),dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz);
   assert.ok(Math.abs(e.geometry.width-(Math.abs(dx)+.1*Math.abs(dz/length))*2.4)<1e-10);
   assert.ok(Math.abs(e.geometry.depth-(Math.abs(dz)+.1*Math.abs(dx/length))*2.4)<1e-10);assert.equal(e.geometry.height,24);
  }
 }
});
test('continuous C# profiles keep the finite modern lap counter as hidden editable evidence',()=>{
 for(const id of ['arduino-level1','arduino-level2']){const d=compose(id);assert.equal(d.rules.completion,'manual');assert.equal(d.entities.find(e=>e.id==='ballz-lap-display').visible,false);assert.ok(d.entities.some(e=>e.id==='ballz-lap-digit-1'));}
});
test('Unity keeps its source finish scale and complete quaternion-derived rotation and countdown data',()=>{
 const d=compose('unity-ballz18'),f=d.entities.find(e=>e.id==='ballz18-finish');
 assert.deepEqual(f.transform.position,unity.source.finish.position);assert.deepEqual(f.transform.scale,unity.source.finish.scale);assert.equal(f.transform.rotationDegrees.length,3);
 assert.deepEqual(d.rules.presentation.camera.position,source.unityCamera.position);assert.deepEqual(d.rules.presentation.countdown,{delaySeconds:.5,intervalSeconds:1,audioEntityId:'ballz18-audio'});
});
test('pure ASCII parsing retains unknown-symbol rejection without constructing a persistent library',()=>{
 const level=parseLevelAscii({id:'isolated-source',label:'Isolated',rows:['#####','#SoF#','#####'],cellSize:2.4});assert.equal(level.id,'isolated-source');
 assert.throws(()=>parseLevelAscii({id:'bad',label:'Bad',rows:['?S']}));
});

test('cold loading overlapping scenery preserves pickups until the declared player actually crosses',()=>{
 const d={schema:'graphysx.agent-world/v2',id:'cold-overlap',label:'Cold overlap',environment:{physics:{gravity:[0,0,0]}},entities:[
  {id:'ball',type:'sphere',transform:{position:[-10,0,0]},physics:{mode:'dynamic'}},
  {id:'crate',type:'box',physics:{mode:'dynamic'}},
  {id:'ring',type:'sphere',physics:{mode:'trigger'},interactions:[{id:'take',type:'toggle-visibility',targetIds:['ring']}]}
 ],rules:{schema:'graphysx.agent-rules/v1',subjectId:'ball',completion:'collectibles',collectibles:{triggerIds:['ring'],targetCount:1}}};
 const runtime=new AgentWorldRuntime(d),api=createAgentWorldApi(runtime);
 try{assert.equal(api.query({ids:['ring']})[0].visible,true);api.pause(true);assert.deepEqual(api.exportDocument().entities.find(e=>e.id==='ring').visible,true);api.step(.01);assert.equal(api.query({ids:['ring']})[0].visible,true);assert.equal(api.rules.status().collected.length,0);assert.ok(api.update('ball',{transform:{position:[0,0,0]}}).ok);api.step(.01);assert.equal(api.query({ids:['ring']})[0].visible,false);assert.equal(api.rules.status().phase,'complete');}finally{runtime.dispose();}
});
