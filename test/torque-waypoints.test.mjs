import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {before,after,test} from 'node:test';
import {build} from 'vite';
import {validateStoredSceneDefinition} from '../server/scene-commands.mjs';
let output,Runtime;
before(async()=>{output=mkdtempSync(join(tmpdir(),'graphysx-torque-'));const root=fileURLToPath(new URL('../',import.meta.url));await build({configFile:join(root,'vite.world-service.config.ts'),root,build:{outDir:output,emptyOutDir:true},logLevel:'silent'});({AgentWorldRuntime:Runtime}=await import(pathToFileURL(join(output,'world.js')).href));});
after(()=>{if(!output)return;const target=resolve(output),inside=relative(resolve(tmpdir()),target);assert.ok(inside&&!inside.startsWith('..')&&!inside.includes(':'));rmSync(target,{recursive:true,force:true});});
const scene=(steering={driveMode:'torque',force:5,angularSpeedCap:15})=>({schema:'graphysx.agent-world/v2',id:'torque-test',label:'Physical torque and waypoint test',environment:{ground:{visible:false},physics:{gravity:[0,0,0]}},entities:[{id:'ball',type:'sphere',geometry:{radius:.5},transform:{position:[0,10,0]},physics:{mode:'dynamic',mass:1,linearDamping:0,angularDamping:0},steering},{id:'route',type:'spline',path:{points:[[0,10,-10],[10,10,-10]],closed:true}}]});
const ball=r=>r.query({ids:['ball']})[0];
test('pure torque spins a free sphere without linear impulse and enforces the angular cap',()=>{
 const r=new Runtime(scene());assert.equal(r.steerLive('ball',{headingDegrees:180,thrust:1}).ok,true);r.step(1/60);let s=ball(r);assert.ok(s.physics.angularVelocity[0]>.7&&s.physics.angularVelocity[0]<1);assert.ok(Math.hypot(...s.physics.linearVelocity)<1e-5);
 r.step(1);s=ball(r);assert.ok(Math.hypot(...s.physics.angularVelocity)<=15.001);assert.ok(Math.hypot(...s.physics.linearVelocity)<1e-5);assert.equal(r.getState().revision,0);
});
test('ordinary force steering retains its existing linear integration and default export shape',()=>{
 const source=scene({force:5,speedCap:100});const r=new Runtime(source);r.steerLive('ball',{headingDegrees:90,thrust:1});r.step(1);const s=ball(r);assert.ok(Math.abs(s.physics.linearVelocity[0]-5)<.02);assert.ok(Math.hypot(...s.physics.angularVelocity)<1e-5);const saved=r.exportDefinition().entities.find(e=>e.id==='ball').steering;assert.equal(saved.driveMode,undefined);assert.equal(saved.waypoints,undefined);assert.equal(saved.angularSpeedCap,undefined);
});
test('torque produces grounded rolling through contact, rather than translating a free body',()=>{
 const definition=scene();definition.environment.physics.gravity=[0,-9.81,0];definition.entities.find(e=>e.id==='ball').transform.position=[0,.5,0];definition.entities.push({id:'floor',type:'box',geometry:{width:100,height:.2,depth:100},transform:{position:[0,-.1,0]},physics:{mode:'static',friction:1,restitution:0}});definition.entities.find(e=>e.id==='ball').physics.friction=1;
 const r=new Runtime(definition);r.steerLive('ball',{headingDegrees:180,thrust:1});r.step(1);const s=ball(r);assert.ok(s.position[2]>1,'Contact converts spin into forward travel');assert.ok(s.position[1]>.45&&s.position[1]<.6);assert.ok(Math.hypot(...s.physics.angularVelocity)<=15.001);
});
test('paused material and controller edits retain the live dynamic pose',()=>{
 const r=new Runtime(scene({force:5,speedCap:100}));r.steerLive('ball',{headingDegrees:90,thrust:1});r.step(1);const before=ball(r);assert.ok(before.position[0]>2);for(const patch of [{material:{color:'#78ccd1'}},{steering:{force:3}}]){const result=r.transaction([{op:'update',id:'ball',patch}]);assert.equal(result.ok,true,result.error);assert.deepEqual(ball(r).position,before.position,'An authored edit must not display/save the old spawn pose');assert.deepEqual(ball(r).physics.linearVelocity,before.physics.linearVelocity);}
});
test('waypoint cursor, source path and damping survive a stored-document roundtrip without phantom manual input',()=>{
 const r=new Runtime(scene({force:5,speedCap:100,waypoints:{pathId:'route',reachRadius:1,cooldownSeconds:1}}));r.step(.1);assert.ok(ball(r).physics.linearVelocity[2]<0);assert.equal(r.transaction([{op:'update',id:'ball',patch:{transform:{position:[0,10,-10]}}}]).ok,true);r.step(1/60);assert.equal(ball(r).steering.waypoints.index,1);
 assert.equal(r.transaction([{op:'update',id:'ball',patch:{transform:{position:[10,10,-10]}}}]).ok,true);r.step(1/60);assert.equal(ball(r).steering.waypoints.index,1,'Cooldown prevents immediately consuming another point');
 const saved=r.exportDefinition();validateStoredSceneDefinition(saved);const copy=new Runtime(saved);assert.equal(ball(copy).steering.waypoints.index,1);assert.equal(ball(copy).steering.thrust,0);assert.deepEqual(copy.exportDefinition().entities.find(e=>e.id==='route').path,saved.entities.find(e=>e.id==='route').path);assert.equal(saved.entities.find(e=>e.id==='ball').physics.angularDamping,0);
});
test('missing paths stop an automatic driver; malformed fields and host-owned path references are rejected',()=>{
 const r=new Runtime(scene({driveMode:'torque',force:5,waypoints:{pathId:'missing'}}));r.step(1);assert.ok(Math.hypot(...ball(r).physics.angularVelocity)<1e-5);
 for(const change of [{driveMode:'teleport'},{angularSpeedCap:NaN},{waypoints:{pathId:'route',index:.5}},{waypoints:{pathId:'route',reachRadius:0}},{waypoints:{pathId:'route',cooldownSeconds:61}},{waypoints:{pathId:'route',cruiseSpeed:0}},{waypoints:{pathId:'route',extra:1}}]){const s=scene(change);assert.throws(()=>validateStoredSceneDefinition(s));}
 assert.equal(r.create(scene({waypoints:{pathId:'live-agent:reserved'}})).ok,false);
 assert.equal(r.create(scene({waypoints:{pathId:'route',markerId:'live-agent:reserved'}})).ok,false);
});
test('the optional marker follows the active point through parents and persists with the driver',()=>{
 const definition=scene({force:5,waypoints:{pathId:'route',markerId:'target',cruiseSpeed:5}});definition.entities.push({id:'holder',type:'group',transform:{position:[10,0,0]}},{id:'target',type:'box',parentId:'holder'});const r=new Runtime(definition);r.step(1/60);assert.deepEqual(r.query({ids:['target']})[0].position,[0,10,-10]);assert.equal(r.transaction([{op:'update',id:'ball',patch:{transform:{position:[0,10,-10]}}}]).ok,true);r.step(1/60);assert.deepEqual(r.query({ids:['target']})[0].position,[10,10,-10]);const saved=r.exportDefinition();assert.equal(saved.entities.find(e=>e.id==='ball').steering.waypoints.markerId,'target');assert.equal(saved.entities.find(e=>e.id==='ball').steering.waypoints.cruiseSpeed,5);validateStoredSceneDefinition(saved);
});
