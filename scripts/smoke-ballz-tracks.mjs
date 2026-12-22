import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {launchSmokeBrowser,applySmokeTimeout} from './smoke-harness.mjs';
import {namedSave,readStoredScene,sceneDocument,canonicalScene,drawStudio} from './studio-smoke-helpers.mjs';
const base=process.env.SMOKE_BASE??'http://127.0.0.1:4210/',output=path.resolve(process.env.SMOKE_ARTIFACTS??'output/playwright/ballz-tracks');await mkdir(output,{recursive:true});
const browser=await launchSmokeBrowser(),errors=[],receipts=[];let active;
const ready=page=>page.waitForFunction(()=>{const a=JSON.parse(window.render_game_to_text?.()??'{}').application;return a?.ready&&a.framed;});
const shot=async(page,name)=>{await drawStudio(page);await page.screenshot({path:path.join(output,name+'.png')});};
const same=async(actual,expected,label)=>{if(!isDeepStrictEqual(canonicalScene(actual),canonicalScene(expected))){await writeFile(path.join(output,'actual.json'),JSON.stringify(actual));await writeFile(path.join(output,'expected.json'),JSON.stringify(expected));throw Error(label+'; exact documents recorded');}};
const open=async(viewport={width:1440,height:960})=>{const context=await browser.newContext({viewport,reducedMotion:'reduce'}),page=applySmokeTimeout(await context.newPage());active=page;page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.failure()?.errorText+' '+r.url());});return {page,context};};
const layout=async page=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);for(const selector of ['[data-tracks-home]','[data-tracks-studio]','[data-tracks-frame]']){const b=page.locator(selector);await b.scrollIntoViewIfNeeded();assert.ok(await b.evaluate(e=>{const r=e.getBoundingClientRect();return r.height>=44&&r.width>=44&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),selector+' reachable');}};
try{
 const {page,context}=await open();await page.goto(new URL('?intro=0',base).href);await page.locator('.gx-go-archive').click();await page.locator('[data-scene-id="archive-ballz-tracks"]').click();await ready(page);await layout(page);
 assert.equal(new URL(page.url()).searchParams.get('app'),'tracks');assert.equal(await page.locator('[data-tracks-select] option').count(),9);
 const measured=[];
 for(const id of ['slide1-atmel-active','slide1a-legacy-active','level-slides','level-steps','slide-bump','slide-bump-gridtex','ballz-track1','slide1-stockroom-revision','level1-ballz2015']){
  await page.locator('[data-tracks-select]').selectOption(id);await page.click('[data-tracks-frame]');
  const bounds=await page.evaluate(async id=>{const host=window.__GRAPHYSX_HOST__,source=await(await fetch('/assets/ports/archive-ballz-tracks-v2.json')).json(),m=source.models.find(m=>m.id===id),object=host.world.getEntityObject('tracks-source-'+id+'-model'),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];object.updateWorldMatrix(true,true);
   object.traverseVisible(mesh=>{if(!mesh.isMesh)return;const positions=mesh.geometry.attributes.position;for(let i=0;i<positions.count;i++){const point=host.camera.position.clone().fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld);for(let a=0;a<3;a++){min[a]=Math.min(min[a],point.getComponent(a));max[a]=Math.max(max[a],point.getComponent(a));}}});
   const anchor=m.normalization?.anchor??m.bounds.min.map((n,a)=>(n+m.bounds.max[a])/2),factor=m.normalization?.displayScale??24/Math.max(...m.bounds.size),expectedMin=[],expectedMax=[];
   for(let a=0;a<3;a++){const values=[m.bounds.min[a],m.bounds.max[a]].map(n=>((m.host?.position?.[a]??0)+n*(m.host?.scale?.[a]??1)-anchor[a])*factor*(a===2?-1:1));expectedMin.push(Math.min(...values));expectedMax.push(Math.max(...values));}return {id,min,max,expectedMin,expectedMax};},id);
  for(let a=0;a<3;a++){assert.ok(Math.abs(bounds.min[a]-bounds.expectedMin[a])<5e-4,id+' min');assert.ok(Math.abs(bounds.max[a]-bounds.expectedMax[a])<5e-4,id+' max');}measured.push(bounds);
  await shot(page,'track-'+id);
 }
 console.log('PASS native bounds for all nine distinct geometries');
 await page.click('[data-tracks-markers]');
 assert.equal(await page.locator('[data-tracks-select]').inputValue(),'slide1-atmel-active');
 const markerProof=await page.evaluate(async()=>{
  const api=window.__GRAPHYSX__,host=window.__GRAPHYSX_HOST__,source=await(await fetch('/assets/ports/archive-ballz-tracks-v2.json')).json();
  const markers=api.query({tag:'atmel-debug-marker'}),normalization=source.models[0].normalization;
  const samples=[0,49,99].map(i=>{
   const marker=markers.find(e=>e.id==='tracks-atmel-markers-'+(i+1)),object=host.world.getEntityObject(marker.id);
   const point=object.getWorldPosition(host.camera.position.clone()),screen=point.clone().project(host.camera);
   return {i,world:point.toArray(),expected:[10*i,100-i,10*i].map((n,a)=>(n-normalization.anchor[a])*normalization.displayScale*(a===2?-1:1)),onCanvas:Math.abs(screen.x)<1&&Math.abs(screen.y)<1&&document.elementFromPoint((screen.x+1)*innerWidth/2,(1-screen.y)*innerHeight/2)?.tagName==='CANVAS'};
  });
  return {count:markers.length,samples,group:api.query({ids:['tracks-atmel-markers']})[0].visible,stage:JSON.parse(window.render_game_to_text()).application.view};
 });
 assert.equal(markerProof.count,100);assert.equal(markerProof.group,true);assert.equal(markerProof.stage,'markers');
 for(const sample of markerProof.samples){assert.ok(Math.hypot(...sample.world.map((n,a)=>n-sample.expected[a]))<.0001);assert.ok(sample.onCanvas,'Marker field framed outside the overlay');}
 await shot(page,'atmel-source-markers');await page.click('[data-tracks-frame]');await shot(page,'atmel-complete-assembly');
 await page.evaluate(()=>{const result=window.__GRAPHYSX__.update('tracks-atmel-markers-1',{label:'My original debug marker'});if(!result.ok)throw Error(result.error);});
 await page.evaluate(()=>{const api=window.__GRAPHYSX__,id='tracks-source-slide1-atmel-active-model',slot=api.query({ids:[id]})[0].materialSlots[0].id;const r=api.update(id,{label:'My restored Slide 1',modelMaterialOverrides:{[slot]:{color:'#cfb187'}}});if(!r.ok)throw Error(r.error);api.spawn({id:'my-track-object',type:'box',transform:{position:[3,1,0]}});});
 await page.click('[data-tracks-source]');await page.click('[data-tracks-compare]');assert.equal(await page.locator('[data-tracks-compare]').getAttribute('aria-pressed'),'true');await shot(page,'two-slide1-revisions');
 await page.evaluate(()=>window.__GRAPHYSX__.undo());await page.waitForFunction(()=>document.querySelector('[data-tracks-source]').getAttribute('aria-pressed')==='true');await page.evaluate(()=>window.__GRAPHYSX__.redo());await page.waitForFunction(()=>document.querySelector('[data-tracks-compare]').getAttribute('aria-pressed')==='true');
 await page.click('[data-tracks-drop]');await page.waitForFunction(()=>{const a=JSON.parse(window.render_game_to_text()).application;if(a.pendingDrop||a.view!=='trial')return false;window.__GRAPHYSX__.pause(true);return true;});
 await page.evaluate(()=>{const api=window.__GRAPHYSX__,definition=api.exportDocument().entities.find(e=>e.id==='tracks-trial-ball');const control=structuredClone(definition);control.id='freefall-control';control.transform.position[0]+=30;const r=api.spawn(control);if(!r.ok)throw Error(r.error);});
 await page.waitForFunction(()=>window.__GRAPHYSX__.query({ids:['freefall-control']})[0]?.physics?.collider.effective==='convex-hull');
 const physics=await page.evaluate(()=>{const api=window.__GRAPHYSX__,ball=()=>api.query({ids:['tracks-trial-ball']})[0],control=()=>api.query({ids:['freefall-control']})[0],start=ball(),samples=[];let contact=null;const mesh=window.__GRAPHYSX_HOST__.world.getEntityObject('tracks-trial-slide');mesh.updateWorldMatrix(true,true);let top=-Infinity;mesh.traverseVisible(m=>{if(!m.isMesh)return;const p=m.geometry.attributes.position;for(let i=0;i<p.count;i++)top=Math.max(top,mesh.position.clone().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).y);});for(let i=0;i<300;i++){api.step(1/60);const actual=ball(),free=control();if(!contact&&actual.position[1]-free.position[1]>.1)contact={step:i+1,position:actual.position,free:free.position,velocity:actual.physics.linearVelocity,top};if(i%30===29)samples.push({actual:actual.position,free:free.position});}const result={start,samples,end:ball(),control:control(),contact,slide:api.query({ids:['tracks-trial-slide']})[0],gravity:api.state().environment.physics.gravity};api.remove('freefall-control');return result;});
 assert.equal(physics.start.physics.collider.effective,'convex-hull');assert.equal(physics.slide.physics.collider.effective,'trimesh');assert.equal(physics.slide.physics.collider.triangleCount,552);assert.equal(physics.start.physics.mass,5000);assert.ok(physics.start.position[1]-physics.end.position[1]>2,'Ball reaches the track rather than sleeping in mid-air');
 assert.ok(physics.contact,'Collision changes the trajectory relative to an identical free-falling body');assert.ok(physics.contact.position[1]-.5<=physics.contact.top+.15,'Contact occurs at visible native geometry');assert.ok(physics.contact.position[1]-physics.contact.free[1]>.1);assert.ok(physics.start.position[1]-physics.control.position[1]>5,'The control keeps falling under the same solver and gravity');
 const freeFall=physics.control.position[1];await shot(page,'actual-native-geometry-physics');
 await page.click('[data-tracks-reset]');await page.waitForFunction(()=>{if(JSON.parse(window.render_game_to_text()).application.pendingDrop)return false;window.__GRAPHYSX__.pause(true);return true;});
 const reset=await page.evaluate(()=>window.__GRAPHYSX__.query({ids:['tracks-trial-ball']})[0]);assert.ok(Math.hypot(...reset.position.map((n,a)=>n-physics.start.position[a]))<.05);assert.ok(Math.hypot(...reset.physics.linearVelocity)<.05);
 await page.click('[data-tracks-follow]');assert.equal(await page.locator('[data-tracks-follow]').getAttribute('aria-pressed'),'true');
 await page.evaluate(()=>{for(let i=0;i<42;i++)window.__GRAPHYSX__.step(1/60);});
 await page.waitForFunction(()=>{const a=JSON.parse(window.render_game_to_text()).application;return a.camera.following&&Math.hypot(...a.camera.target.map((n,i)=>n-a.ball[i]))<.04;});
 const chase=await page.evaluate(()=>{const a=JSON.parse(window.render_game_to_text()).application,body=window.__GRAPHYSX__.query({ids:['tracks-trial-ball']})[0];return {ball:a.ball,target:a.camera.target,offset:a.camera.position.map((n,i)=>n-a.camera.target[i]),velocity:a.nativeVelocity,worldVelocity:body.physics.linearVelocity,orbit:window.__GRAPHYSX_HOST__.orbitEnabled};});
 assert.equal(chase.orbit,false);assert.ok(Math.hypot(...chase.offset.map((n,i)=>n-[0,7,-6][i]))<.0001);
 assert.ok(chase.ball[1]<reset.position[1]-.2);assert.ok(Math.hypot(...chase.velocity.map((n,i)=>n-chase.worldVelocity[i]/.02*(i===2?-1:1)))<.0001);
 assert.ok((await page.locator('[data-tracks-speed]').textContent()).includes('unités source/s Web'));await shot(page,'atmel-ball-follow');
 await page.click('[data-tracks-frame]');assert.equal(await page.locator('[data-tracks-follow]').getAttribute('aria-pressed'),'false');assert.equal(await page.evaluate(()=>window.__GRAPHYSX_HOST__.orbitEnabled),true);
 await page.click('[data-tracks-reset]');await page.waitForFunction(()=>!JSON.parse(window.render_game_to_text()).application.pendingDrop);
 const expected=await sceneDocument(page);await page.click('[data-tracks-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();await same(await sceneDocument(page),expected,'Studio keeps every hidden source, user edit and trial body');
 await namedSave(page,'BallZ pistes retrouvées');const raw=await readStoredScene(page,'BallZ pistes retrouvées');await same(JSON.parse(raw),expected,'Stored document preserves all content');await page.reload();
 await page.waitForFunction(expected=>{const api=window.__GRAPHYSX__,models=api?.query({type:'model'})??[];return api?.state()?.world.id===expected.id&&api.query().length===expected.count&&models.length===14&&models.every(m=>m.asset?.status==='ready');},{id:expected.id,count:expected.entities.length});
 await same(await sceneDocument(page),expected,'Cold reopening preserves the entire authored scene');await shot(page,'tracks-studio-reopened');receipts.push({nativeBounds:measured.length,viewsPreserveEdits:true,markerProof,chase,physics:{samples:physics.samples,contact:physics.contact,freeFall,actualY:physics.end.position[1]},savedCharacterCount:raw.length});await context.close();
 {
  const {page,context}=await open();await page.goto(new URL('?app=tracks&intro=0',base).href);await ready(page);await page.click('[data-tracks-markers]');
  const expected=await sceneDocument(page);assert.equal(expected.entities.find(e=>e.id==='tracks-atmel-markers').visible,true);
  await page.click('[data-tracks-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();await same(await sceneDocument(page),expected,'Studio preserves the active native assembly');
  await namedSave(page,'Atmel · repères d’origine');await same(JSON.parse(await readStoredScene(page,'Atmel · repères d’origine')),expected,'Named marker scene includes all original positions');await page.reload();
  await page.waitForFunction(()=>window.__GRAPHYSX__?.state()?.world.id==='archive-ballz-tracks'&&window.__GRAPHYSX__.query({tag:'atmel-debug-marker'}).length===100&&window.__GRAPHYSX__.query({type:'model'}).every(m=>m.asset?.status==='ready'));
  await same(await sceneDocument(page),expected,'Cold reopening keeps the native marker view active');await shot(page,'atmel-assembly-studio-reopened');receipts.push({markerAssemblyColdReopen:true});await context.close();
 }
 for(const viewport of [{width:390,height:844},{width:320,height:740},{width:844,height:390}]){
  const {page,context}=await open(viewport);await page.goto(new URL('?app=tracks&track=level1-ballz2015&intro=0',base).href);await ready(page);await layout(page);assert.equal(await page.evaluate(()=>window.__GRAPHYSX__.state().paused),true);
  assert.equal(await page.locator('[data-tracks-select]').inputValue(),'level1-ballz2015');
  await page.locator('[data-tracks-select]').selectOption('level-steps');await page.locator('[data-tracks-frame]').scrollIntoViewIfNeeded();await page.click('[data-tracks-frame]');await shot(page,'tracks-steps-'+viewport.width);
  assert.ok(await page.evaluate(()=>{const host=window.__GRAPHYSX_HOST__,object=host.world.getEntityObject('tracks-source-level-steps-model'),bounds=[];object.updateWorldMatrix(true,true);object.traverseVisible(m=>{if(m.isMesh){const p=m.geometry.attributes.position;for(let i=0;i<p.count;i++)bounds.push(host.camera.position.clone().fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).project(host.camera));}});const x=bounds.reduce((n,p)=>n+p.x,0)/bounds.length,y=bounds.reduce((n,p)=>n+p.y,0)/bounds.length;return bounds.every(p=>Math.abs(p.x)<1&&Math.abs(p.y)<1)&&document.elementFromPoint((x+1)*innerWidth/2,(1-y)*innerHeight/2)?.tagName==='CANVAS';}),'Native model visible outside opaque controls');
  receipts.push({viewport,unobscuredNativeGeometry:true});await context.close();
 }
 assert.deepEqual(errors,[]);await writeFile(path.join(output,'ballz-tracks.json'),JSON.stringify({passed:true,errors,receipts},null,2));console.log('PASS BallZ tracks: native geometry, revision comparison, real collisions, Studio/save/reopen and compact layouts');
}catch(error){if(active&&!active.isClosed())await active.screenshot({path:path.join(output,'failure.png')}).catch(()=>{});await writeFile(path.join(output,'ballz-tracks-failure.json'),JSON.stringify({error:error.message,errors,receipts},null,2));throw error;}finally{await browser.close();}
