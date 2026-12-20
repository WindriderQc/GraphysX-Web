import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import {launchPersistentSmokeContext,applySmokeTimeout} from './smoke-harness.mjs';
import {namedSave,readStoredScene,sceneDocument,canonicalScene,drawStudio} from './studio-smoke-helpers.mjs';

const base=process.env.SMOKE_BASE??'http://127.0.0.1:4210/',output=path.resolve(process.env.SMOKE_ARTIFACTS??'output/playwright/ballz18');
await fs.mkdir(output,{recursive:true});
const profile=await fs.mkdtemp(path.join(output,'ballz18-browser-'));
const errors=[],receipts=[];let active;
const state=p=>p.evaluate(()=>JSON.parse(window.render_game_to_text()).application);
const ready=p=>p.waitForFunction(()=>{const a=JSON.parse(window.render_game_to_text?.()??'{}').application;return a?.id==='ballz18'&&a.ready&&a.framed;});
const open=async(viewport={width:1440,height:960})=>{
 const context=await launchPersistentSmokeContext(profile,{viewport,reducedMotion:'reduce'}),page=applySmokeTimeout(await context.newPage());active=page;
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.failure()?.errorText+' '+r.url());});
 return {context,page};
};
const shot=async(p,name)=>{await p.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(false));await drawStudio(p);await p.screenshot({path:path.join(output,name+'.png')});await p.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(true));};
const same=async(actual,expected,label)=>{if(!isDeepStrictEqual(canonicalScene(actual),canonicalScene(expected))){await fs.writeFile(path.join(output,'actual.json'),JSON.stringify(actual));await fs.writeFile(path.join(output,'expected.json'),JSON.stringify(expected));throw Error(label+'; full documents recorded');}};
const projection=p=>p.evaluate(()=>{
 const h=window.__GRAPHYSX_HOST__,points=[];
 for(const e of window.__GRAPHYSX__.query({type:'model'})){if(!e.id.startsWith('ballz18-level-'))continue;const o=h.world.getEntityObject(e.id);o.updateWorldMatrix(true,true);o.traverseVisible(m=>{if(m.isMesh){const v=m.geometry.attributes.position;for(let i=0;i<v.count;i++)points.push(h.camera.position.clone().fromBufferAttribute(v,i).applyMatrix4(m.matrixWorld).project(h.camera));}});}
 const min=[Math.min(...points.map(p=>p.x)),Math.min(...points.map(p=>p.y))],max=[Math.max(...points.map(p=>p.x)),Math.max(...points.map(p=>p.y))],x=(min[0]+max[0])/2,y=(min[1]+max[1])/2;
 return {min,max,span:[(max[0]-min[0])*innerWidth/2,(max[1]-min[1])*innerHeight/2],unobscured:document.elementFromPoint((x+1)*innerWidth/2,(1-y)*innerHeight/2)?.tagName==='CANVAS'};
});
const reachable=async(p,selectors)=>{assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);for(const selector of selectors){const e=p.locator(selector);await e.scrollIntoViewIfNeeded();assert.ok(await e.evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.width>=44&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),selector+' is reachable at 44px');}};
const begin=async p=>{await p.click('[data-b18-start]:enabled');await p.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(true));await p.evaluate(()=>window.advanceTime(3600));assert.equal((await state(p)).phase,'running');};
try{
 let {page,context}=await open();await page.goto(new URL('?intro=0',base).href);await page.locator('.gx-go-games').click();await page.locator('[data-collection="all"]').click();await page.locator('[data-course-id="archive-ballz18-ai"]').click();await ready(page);
 assert.equal(new URL(page.url()).searchParams.get('app'),'ballz18');await reachable(page,['[data-b18-home]','[data-b18-studio]','[data-b18-start]']);await shot(page,'ballz18-menu');
 const source=await page.evaluate(async()=>await(await fetch('/assets/ports/archive-ballz18.json')).json());
 const bounds=await page.evaluate(models=>{
  const h=window.__GRAPHYSX_HOST__;return models.filter(m=>m.id.startsWith('level-')).map(m=>{
   const o=h.world.getEntityObject('ballz18-'+m.id),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];o.updateWorldMatrix(true,true);
   o.traverse(mesh=>{if(!mesh.isMesh)return;const a=mesh.geometry.attributes.position;for(let i=0;i<a.count;i++){const p=o.position.clone().fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld).toArray();for(let j=0;j<3;j++){min[j]=Math.min(min[j],p[j]);max[j]=Math.max(max[j],p[j]);}}});return {id:m.id,min,max,expected:m.bounds};
  });
 },source.models);
 assert.equal(bounds.length,8);for(const b of bounds)for(let i=0;i<3;i++){assert.ok(Math.abs(b.min[i]-b.expected.min[i])<1e-4,b.id+' minimum');assert.ok(Math.abs(b.max[i]-b.expected.max[i])<1e-4,b.id+' maximum');}
 const overview=await projection(page);assert.ok(overview.min.every(n=>n>-1)&&overview.max.every(n=>n<1)&&overview.unobscured);
 const solids=await page.evaluate(()=>window.__GRAPHYSX__.query({type:'model'}).filter(e=>e.physics).map(e=>[e.id,e.physics.collider.effective]).sort());
 assert.deepEqual(solids,[['ballz18-level-0','trimesh'],['ballz18-wood','auto']]);
 receipts.push({solids});
 const character=await page.evaluate(()=>{
  const {api,world}=window.__GRAPHYSX_HOST__,id='ballz18-character',model=world.getEntityObject(id+'-model');
  const actor=()=>api.query({ids:[id]})[0],bone=model.getObjectByName('EthanLeftLeg');
  const meshes=[];model.traverse(o=>{if(o.isSkinnedMesh)meshes.push({bones:o.skeleton.bones.length,map:!!o.material.map,normal:!!o.material.normalMap});});
  const before=actor().position,q0=bone.quaternion.toArray();
  const r=api.step(.4);if(!r.ok)throw Error(r.error);
  const after=actor().position,q1=bone.quaternion.toArray();
  const centre=world.getEntityObject(id).position.clone(),facing=world.getEntityObject(id).quaternion;
  const eye=centre.clone().add(centre.clone().set(1.8,.5,3).applyQuaternion(facing));
  window.__GRAPHYSX_HOST__.frameView(eye.toArray(),centre.toArray(),0);
  return {before,after,q0,q1,meshes};
 });
 assert.deepEqual(character.meshes.map(m=>m.bones).sort((a,b)=>a-b),[12,70]);assert.ok(character.meshes.every(m=>m.map&&m.normal));
 assert.ok(Math.hypot(...character.after.map((n,i)=>n-character.before[i]))>.1);
 assert.ok(Math.hypot(...character.after.map((n,i)=>n-character.before[i]))<=.401);
 assert.notDeepEqual(character.q0,character.q1,'The original walking clip changes actual bone poses');
 await shot(page,'ballz18-ethan-walking');await page.click('[data-b18-frame]');receipts.push({character});
 const initial=await state(page);assert.ok(initial.player.position[1]<2&&initial.player.position[1]>.4,'Settling retains the live body pose');
 await page.click('[data-b18-start]');const stationary=(await state(page)).player.position;await page.keyboard.down('ArrowUp');await page.evaluate(()=>window.advanceTime(400));assert.deepEqual((await state(page)).player.position,stationary);
 await page.click('[data-b18-pause]');const pausedCue=(await state(page)).countdown;await page.evaluate(()=>window.advanceTime(1000));assert.equal((await state(page)).countdown,pausedCue);await page.keyboard.up('ArrowUp');await page.click('[data-b18-pause]');await page.evaluate(()=>window.advanceTime(3200));
 let s=await state(page);assert.equal(s.phase,'running');assert.equal(s.readyCues,3);assert.equal(s.goCues,1);assert.equal(s.player.steering.thrust,0);
 await page.keyboard.down('ArrowUp');await page.evaluate(()=>window.advanceTime(350));await page.keyboard.up('ArrowUp');assert.ok(Math.hypot(...(await state(page)).player.position.map((n,i)=>n-stationary[i]))>.02);
 await page.keyboard.down('ArrowRight');await page.evaluate(()=>window.dispatchEvent(new Event('blur')));assert.equal((await state(page)).player.steering.thrust,0);await page.keyboard.up('ArrowRight');
 await page.mouse.move(700,500);await page.mouse.down();assert.equal((await state(page)).player.steering.thrust,1);await page.mouse.up();assert.equal((await state(page)).player.steering.thrust,0);
 const jump=await page.evaluate(()=>{const a=window.__GRAPHYSX__;a.steerLive('ballz18-player',{thrust:0});a.rules.reset();window.advanceTime(50);window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}));const first=a.query({ids:['ballz18-player']})[0].physics.linearVelocity[1];window.advanceTime(50);const before=a.query({ids:['ballz18-player']})[0].physics.linearVelocity[1];window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}));const after=a.query({ids:['ballz18-player']})[0].physics.linearVelocity[1];return {first,before,after};});assert.ok(jump.first>3);assert.equal(jump.after,jump.before,'Airborne jumping cannot add another impulse');
 await page.click('[data-b18-restart]');await page.evaluate(()=>window.advanceTime(3600));
 // Drive the normal player via public steering and actual contact physics. The test
 // driver controls torque only: no teleport, velocity write, gate or score mutation.
 const drive=await page.evaluate(points=>{
  const api=window.__GRAPHYSX__,trace=[];let index=0;
  for(let step=0;step<2600;step++){
   const p=api.query({ids:['ballz18-player']})[0],target=points[index].position,dx=target[0]-p.position[0],dz=target[2]-p.position[2],d=Math.hypot(dx,dz);
   if(d<3)index=(index+1)%points.length;
   const t=points[index].position,x=t[0]-p.position[0],z=t[2]-p.position[2],length=Math.hypot(x,z)||1,v=p.physics.linearVelocity;
   const ax=(x/length*5-v[0])*2,az=(z/length*5-v[2])*2;
   let r=api.steerLive('ballz18-player',{headingDegrees:Math.atan2(ax,-az)*180/Math.PI,thrust:Math.min(1,.7*Math.hypot(ax,az)/5),turn:0});if(!r.ok)throw Error(r.error);r=api.step(.1);if(!r.ok)throw Error(r.error);
   if(step%10===0){const player=api.query({ids:['ballz18-player']})[0],rival=api.query({ids:['ballz18-rival']})[0],standings=api.rules.standings();trace.push({seconds:(step+1)/10,position:player.position,rivalPosition:rival.position,rivalVelocity:rival.physics.linearVelocity,player:standings.find(s=>s.subjectId==='ballz18-player').run,rival:standings.find(s=>s.subjectId==='ballz18-rival').run,index:rival.steering.waypoints.index,angularSpeed:Math.hypot(...rival.physics.angularVelocity)});}
   if(api.rules.status().phase==='complete'||api.query({ids:['ballz18-player']})[0].position[1]<-12)break;
  }
  api.steerLive('ballz18-player',{thrust:0});window.advanceTime(1);return {trace,run:api.rules.status(),standings:api.rules.standings()};
 },source.waypoints);
 await fs.writeFile(path.join(output,'physical-race.json'),JSON.stringify(drive,null,2));assert.equal(drive.run.phase,'complete','The unmodified player must physically complete three laps');assert.equal(drive.run.lap,3);
 assert.deepEqual([...new Set(drive.trace.map(s=>s.index))].sort(),[0,1,2,3,4,5,6]);assert.ok(drive.trace.every(s=>s.angularSpeed<=15.002));assert.equal((await state(page)).phase,'complete');await shot(page,'ballz18-three-laps');
 // The rival can finish behind the player. Keep the exact three-lap requirement,
 // and let its independent physics finish after the primary result pauses the UI.
 const rivalFinish=await page.evaluate(()=>{const a=window.__GRAPHYSX__,trace=[];for(let i=0;i<1200;i++){const rival=a.query({ids:['ballz18-rival']})[0],run=a.rules.standings().find(s=>s.subjectId==='ballz18-rival').run;if(i%10===0||run.phase==='complete')trace.push({seconds:i/10,position:rival.position,lap:run.lap,phase:run.phase,angularSpeed:Math.hypot(...rival.physics.angularVelocity)});if(run.phase==='complete'||rival.position[1]<-12)break;const result=a.step(.1);if(!result.ok)throw Error(result.error);}return trace;});
 await fs.writeFile(path.join(output,'rival-finish.json'),JSON.stringify(rivalFinish,null,2));assert.equal(rivalFinish.at(-1)?.lap,3,'BallAI naturally completes three source-path laps');assert.equal(rivalFinish.at(-1)?.phase,'complete');assert.ok(rivalFinish.every(s=>s.angularSpeed<=15.002));
 await page.click('[data-b18-again]');await page.evaluate(()=>window.advanceTime(3600));await page.click('[data-b18-pause]');const pause=await state(page);await page.evaluate(()=>window.advanceTime(1000));assert.deepEqual((await state(page)).player.position,pause.player.position);assert.equal((await state(page)).run.elapsedSeconds,pause.run.elapsedSeconds);
 await page.evaluate(()=>{const a=window.__GRAPHYSX__;for(const [id,patch]of [['ballz18-level-0',{label:'My restored circuit',modelMaterialOverrides:{}}],['ballz18-rival',{steering:{force:4.75}}]]){const r=a.update(id,patch);if(!r.ok)throw Error(r.error);}});
 await page.click('[data-b18-restart]');await page.evaluate(()=>window.advanceTime(3600));await page.click('[data-b18-pause]');assert.equal((await state(page)).rival.steering.force,4.75);
 const midRace=await page.evaluate(()=>{const a=window.__GRAPHYSX__;for(let i=0;i<300;i++){if(a.query({ids:['ballz18-rival']})[0].steering.waypoints.index===3)break;const r=a.step(.1);if(!r.ok)throw Error(r.error);}return a.query({ids:['ballz18-rival']})[0];});assert.equal(midRace.steering.waypoints.index,3,'Save a genuinely advanced pilot, not just a fresh start');
 const expected=await sceneDocument(page),poses=JSON.parse(JSON.stringify(await page.evaluate(()=>window.__GRAPHYSX__.query({ids:['ballz18-player','ballz18-rival','ballz18-character']}).map(p=>({id:p.id,position:p.position,rotationDegrees:p.rotationDegrees})))));for(const p of poses){const e=expected.entities.find(e=>e.id===p.id);e.transform.position=p.position;e.transform.rotationDegrees=p.rotationDegrees;}
 await page.click('[data-b18-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();await same(await sceneDocument(page),expected,'Studio preserves every field and explicitly freezes the two current physical poses');assert.equal(await page.locator('.gx-ballz18').count(),0);
 await page.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(false));await namedSave(page,'BallZ18 retrouvé');const raw=await readStoredScene(page,'BallZ18 retrouvé');await same(JSON.parse(raw),expected,'Named IndexedDB save preserves every authored field');const savedUrl=page.url();await context.close();
 ({page,context}=await open());await page.goto(savedUrl);
 await page.waitForFunction(target=>{const a=window.__GRAPHYSX__,models=a?.query({type:'model'})??[];return a?.state().world.id===target.id&&a.query().length===target.count&&models.length===11&&models.every(m=>m.asset?.status==='ready');},{id:expected.id,count:expected.entities.length});
 await page.locator('.gx-studio-simple:not([hidden])').waitFor();assert.equal(await page.evaluate(()=>window.__GRAPHYSX_HOST__.mode),'editor');assert.equal(await page.evaluate(()=>JSON.parse(window.render_game_to_text()).studio.experience),'simple');
 await same(await sceneDocument(page),expected,'Cold reopen preserves the full saved document');
 const persistent=await page.evaluate(()=>{const a=window.__GRAPHYSX__;a.pause(true);window.__GRAPHYSX_HOST__.setFramesSuspended(true);const before=a.query({ids:['ballz18-rival']})[0].position,ethanBefore=a.query({ids:['ballz18-character']})[0].position;const r=a.step(1);if(!r.ok)throw Error(r.error);return {before,after:a.query({ids:['ballz18-rival']})[0].position,index:a.query({ids:['ballz18-rival']})[0].steering.waypoints.index,ethanBefore,ethanAfter:a.query({ids:['ballz18-character']})[0].position};});assert.ok(Math.hypot(...persistent.after.map((n,i)=>n-persistent.before[i]))>.1,'The saved AI controller works from Studio without the game application');assert.equal(persistent.index,3);assert.ok(Math.hypot(...persistent.ethanAfter.map((n,i)=>n-persistent.ethanBefore[i]))>.1,'The saved Ethan navigation resumes in Studio');await shot(page,'ballz18-studio-cold-reopened');
 receipts.push({nativeObjects:8,bounds,countdownCues:4,groundedJump:jump,physicalThreeLaps:true,saveCharacters:raw.length,completeColdReopen:true,persistentAi:true});await context.close();
 for(const viewport of [{width:390,height:844},{width:320,height:740},{width:844,height:390}]){
  const {page,context}=await open(viewport);await page.goto(new URL('?intro=0',base).href);await page.locator('.gx-go-archive').click();await page.locator('[data-scene-id="archive-ballz18-ai"]').click();await ready(page);
  await reachable(page,['[data-b18-home]','[data-b18-studio]','[data-b18-start]']);await page.click('[data-b18-frame]');await shot(page,'ballz18-menu-'+viewport.width);const overview=await projection(page);assert.ok(overview.min.every(n=>n>-1)&&overview.max.every(n=>n<1)&&overview.unobscured,'Whole course outside compact menu');
  await begin(page);await reachable(page,['[data-b18-home]','[data-b18-studio]','[data-b18-pause]','[data-b18-dir=up]','[data-b18-jump]']);
  const touch=await context.newCDPSession(page),rect=await page.locator('[data-b18-dir=up]').boundingBox();await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});assert.equal((await state(page)).player.steering.thrust,1);await touch.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});assert.equal((await state(page)).player.steering.thrust,0);await touch.detach();
  await shot(page,'ballz18-play-'+viewport.width);const visible=await page.evaluate(()=>{const h=window.__GRAPHYSX_HOST__,p=h.world.getEntityObject('ballz18-player').getWorldPosition(h.camera.position.clone()).project(h.camera);return Math.abs(p.x)<1&&Math.abs(p.y)<1&&document.elementFromPoint((p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2)?.tagName==='CANVAS';});assert.ok(visible,'Follow camera keeps the player outside opaque controls');
  receipts.push({viewport,wholeCourse:true,reachableControls:true,touchCancel:true,unobscuredPlayer:true});await context.close();
 }
 assert.deepEqual(errors,[]);await fs.writeFile(path.join(output,'ballz18.json'),JSON.stringify({passed:true,errors,receipts},null,2));console.log('PASS BallZ18: native meshes, physical three-lap race, controls, countdown, paused edits, Studio/save/cold reopen, persistent AI and compact layouts');
}catch(e){if(active&&!active.isClosed())await active.screenshot({path:path.join(output,'failure.png')}).catch(()=>{});await fs.writeFile(path.join(output,'failure.json'),JSON.stringify({error:e.message,errors,receipts},null,2));throw e;}finally{await active?.context().close();}
