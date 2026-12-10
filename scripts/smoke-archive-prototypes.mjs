import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {launchPersistentSmokeContext,applySmokeTimeout} from './smoke-harness.mjs';
import {namedSave,sceneDocument,canonicalScene,drawStudio,readStoredScene} from './studio-smoke-helpers.mjs';
const base=process.env.SMOKE_BASE??'http://127.0.0.1:4210/',output=path.resolve(process.env.SMOKE_ARTIFACTS??'output/playwright/archive-prototypes');await fs.mkdir(output,{recursive:true});
const ballzFlight = JSON.parse(await fs.readFile(new URL('./fixtures/prototypes/ballz2015-motion.json', import.meta.url), 'utf8'));
const profile=await fs.mkdtemp(path.join(output,'prototypes-profile-')),errors=[],receipts=[];let context,page;
const attach=async()=>{page=applySmokeTimeout(await context.newPage());page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.failure()?.errorText+' '+r.url());});};
const state=()=>page.evaluate(()=>JSON.parse(window.render_game_to_text()).application);
const ready=()=>page.waitForFunction(()=>JSON.parse(window.render_game_to_text?.()??'{}').application?.ready);
const frozen=()=>page.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(true));
const shot=async name=>{await page.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(false));await drawStudio(page);await page.screenshot({path:path.join(output,name+'.png')});await frozen();};
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const reach=async selectors=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);for(const s of selectors){const e=page.locator(s);await e.scrollIntoViewIfNeeded();assert.ok(await e.evaluate(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),s+' must be reachable at44px');}};
const projected=async ids=>{const p=await page.evaluate(ids=>{const h=window.__GRAPHYSX_HOST__,v=h.camera.position.clone();let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,minZ=Infinity,maxZ=-Infinity;for(const id of ids){const o=h.world.getEntityObject(id);o?.updateWorldMatrix(true,true);o?.traverseVisible(m=>{const p=m.geometry?.attributes.position;if(!p)return;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).project(h.camera);minX=Math.min(minX,v.x);maxX=Math.max(maxX,v.x);minY=Math.min(minY,v.y);maxY=Math.max(maxY,v.y);minZ=Math.min(minZ,v.z);maxZ=Math.max(maxZ,v.z);}});}const x=(minX+maxX+2)/4*innerWidth,y=(2-minY-maxY)/4*innerHeight;return {minX,maxX,minY,maxY,minZ,maxZ,hit:document.elementFromPoint(x,y)?.tagName};},ids);assert.ok([p.minX,p.minY,p.minZ].every(v=>v>-1)&&[p.maxX,p.maxY,p.maxZ].every(v=>v<1),'All subject vertices must be inside the frustum: '+JSON.stringify(p));assert.equal(p.hit,'CANVAS','Subject must be clear of controls');return p;};
try{
 context=await launchPersistentSmokeContext(profile,{viewport:{width:1440,height:960},reducedMotion:'no-preference'});await attach();
 for(const kind of ['blender-level1','spline-flight']){
  console.log('prototypes: '+kind);
  await page.goto(new URL('?intro=0',base).href);await page.click('.gx-go-archive');await page.click('[data-scene-id="archive-'+kind+'"]');await ready();await frozen();
  const subject=kind==='blender-level1'?'blender-level1-surface':'spline-airplane';
  await reach(['[data-prototype-home]','[data-prototype-studio]','[data-prototype-frame]']);await projected(kind==='blender-level1'?[subject]:['spline-current-path',subject]);await shot(kind);
  if(kind==='blender-level1'){
   const geometry=await page.evaluate(()=>{const h=window.__GRAPHYSX_HOST__,o=h.world.getEntityObject('blender-level1-surface');let vertices=0,triangles=0;o.traverse(m=>{if(m.isMesh){vertices+=m.geometry.attributes.position.count;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;}});return {vertices,triangles};});assert.deepEqual(geometry,{vertices:33984,triangles:11328});
   await page.click('[data-prototype-native]');const camera=(await state()).camera;assert.ok(distance(camera.position,[7.481132,5.343665,6.50764])<1e-9);assert.ok(Math.abs(camera.fov-31.417275658)<1e-6);await shot('level1-source-camera');await page.click('[data-prototype-frame]');
  }else{
   await page.evaluate(()=>window.__GRAPHYSX__.pause(true));
   const samples = [];
   for (const reference of ballzFlight.positionSamples) {
     const actual = await page.evaluate(seconds => {
       const host = window.__GRAPHYSX_HOST__;
       const elapsed = host.world.getElapsedSeconds();
       const stepped = host.api.step(seconds - elapsed);
       if (!stepped.ok) throw Error(stepped.error);
       return {
         seconds: host.world.getElapsedSeconds(),
         position: host.world.getEntityObject('spline-airplane-carrier').position.toArray(),
       };
     }, reference.seconds);
     const [x, y, z] = reference.position;
     const error = distance(actual.position, [x, y, -z]);
     assert.ok(Math.abs(actual.seconds - reference.seconds) < 1e-6);
     assert.ok(error < .2, 'BallZ2015 TV3D pose difference: ' + JSON.stringify({ reference, actual, error }));
     samples.push({ ...actual, error });
   }
   await fs.writeFile(path.join(output, 'tv3d-flight-comparison.json'), JSON.stringify(samples, null, 2));
   await page.click('[data-prototype-restart]');
   const orientation=await page.evaluate(()=>{const h=window.__GRAPHYSX_HOST__,plane=h.world.getEntityObject('spline-airplane'),carrier=h.world.getEntityObject('spline-airplane-carrier');carrier.updateWorldMatrix(true,true);return {forward:plane.getWorldDirection(h.camera.position.clone()).multiplyScalar(-1).toArray(),travel:carrier.getWorldDirection(h.camera.position.clone()).toArray()};});assert.ok(orientation.forward.reduce((s,v,i)=>s+v*orientation.travel[i],0)>.999);
   await page.click('[data-prototype-follow]');await page.evaluate(()=>{const h=window.__GRAPHYSX_HOST__;window.__prototypeFrames=[];h.world.setPaused(false);const stop=h.subscribeAfterRender(delta=>{const e=h.world.getEntityObject('spline-airplane-carrier');window.__prototypeFrames.push({delta,position:e.position.toArray(),camera:h.camera.position.toArray()});if(window.__prototypeFrames.length>=30)stop();});h.setFramesSuspended(false);});await page.waitForFunction(()=>window.__prototypeFrames.length>=30);await frozen();
   const trace=await page.evaluate(()=>window.__prototypeFrames);let moving=0,stale=0;for(let i=1;i<trace.length;i++)if(distance(trace[i].position,trace[i-1].position)>.001){moving++;if(distance(trace[i].camera,trace[i-1].camera)<1e-6)stale++;}assert.ok(moving>=20);assert.equal(stale,0,'Follow camera must move on every moving rendered frame');await fs.writeFile(path.join(output,'follow-frames.json'),JSON.stringify({moving,stale,trace},null,2));await projected(['spline-airplane']);await shot('spline-follow');
   await page.click('[data-prototype-pause]');assert.equal((await state()).paused,true);const still=(await state()).entities.find(e=>e.id==='spline-airplane-carrier').position;await page.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(false));await page.waitForTimeout(180);await frozen();assert.deepEqual((await state()).entities.find(e=>e.id==='spline-airplane-carrier').position,still);
   await page.mouse.move(950,700);await page.mouse.down();await page.mouse.move(980,710,{steps:3});await page.mouse.up();assert.equal((await state()).follow,false,'Manual orbit interrupts follow');
   await page.evaluate(()=>window.__GRAPHYSX__.pause(true));await page.click('[data-prototype-lines]');assert.ok((await state()).entities.filter(e=>e.tags.includes('source-polyline')).every(e=>!e.visible));
   await page.evaluate(()=>{const r=window.__GRAPHYSX__.spawn({id:'keep-before-restart',type:'box',transform:{position:[30,20,-20]},behaviors:[{id:'keep-spin',type:'spin',axis:'y',speedDegrees:12}]});if(!r.ok)throw Error(r.error);});const authored=await sceneDocument(page);await page.click('[data-prototype-restart]');const reset=await sceneDocument(page);assert.deepEqual(reset.entities.filter(e=>e.id!=='spline-airplane-carrier'),authored.entities.filter(e=>e.id!=='spline-airplane-carrier'));assert.ok(distance((await state()).entities.find(e=>e.id==='spline-airplane-carrier').position,[40,15,-70])<.08);await page.click('[data-prototype-frame]');
  }
  await page.evaluate(()=>{const r=window.__GRAPHYSX__.spawn({id:'keep-studio-edit',type:'box',transform:{position:[12,6,-8]},material:{color:'#83b56c'}});if(!r.ok)throw Error(r.error);});
  const expected=await sceneDocument(page);await page.click('[data-prototype-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();assert.equal(await page.locator('.gx-prototypes').count(),0);assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(expected));
  const name='Revived '+kind;await namedSave(page,name);assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page,name))),canonicalScene(expected));const url=page.url();await context.close();
  context=await launchPersistentSmokeContext(profile,{viewport:{width:1440,height:960},reducedMotion:'reduce'});await attach();await page.goto(url);await page.locator('.gx-studio-simple:not([hidden])').waitFor();await page.waitForFunction(id=>window.__GRAPHYSX__.query({ids:[id]})[0]?.asset.status==='ready',subject);await frozen();assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(expected));await projected(kind==='blender-level1'?[subject]:['spline-current-path',subject]);await shot(kind+'-studio-cold');
  if(kind==='spline-flight'){const p=await page.evaluate(()=>window.__GRAPHYSX__.query({ids:['spline-airplane-carrier']})[0].position);await page.evaluate(()=>window.__GRAPHYSX__.step(1));const q=await page.evaluate(()=>window.__GRAPHYSX__.query({ids:['spline-airplane-carrier']})[0].position);assert.ok(distance(p,q)>.1,'Ordinary spline animation survives app disposal and cold save');}
  receipts.push({kind,processRestart:true,exactDocument:true,assetReady:true});
 }
 for(const kind of ['blender-level1','spline-flight'])for(const viewport of [{width:390,height:844},{width:320,height:720},{width:844,height:390}]){
  await page.setViewportSize(viewport);await page.goto(new URL('?app='+kind+'&intro=0',base).href);await ready();await frozen();assert.equal((await state()).paused,true,'Reduced motion defaults to a still visit');await reach(['[data-prototype-home]','[data-prototype-studio]','[data-prototype-frame]',kind==='blender-level1'?'[data-prototype-native]':'[data-prototype-pause]']);await page.click('[data-prototype-frame]');await projected(kind==='blender-level1'?['blender-level1-surface']:['spline-current-path','spline-airplane']);await shot(kind+'-'+viewport.width);if(kind==='spline-flight'){await page.click('[data-prototype-follow]');await projected(['spline-airplane']);await shot('spline-follow-'+viewport.width);}receipts.push({kind,viewport,framed:true,reachable:true});
 }
 assert.deepEqual(errors,[]);await fs.writeFile(path.join(output,'archive-prototypes.json'),JSON.stringify({passed:true,errors,receipts},null,2));console.log('PASS native prototypes, real-frame follow, exact edited persistent saves and responsive framing');
}catch(error){if(page&&!page.isClosed()){await page.screenshot({path:path.join(output,'failure.png')}).catch(()=>{});await fs.writeFile(path.join(output,'failure-state.json'),JSON.stringify(await state().catch(()=>null),null,2));}throw error;}finally{await context?.close();}
