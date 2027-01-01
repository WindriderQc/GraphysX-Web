import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {launchPersistentSmokeContext,launchSmokeBrowser,applySmokeTimeout} from './smoke-harness.mjs';
import {namedSave,sceneDocument,canonicalScene,drawStudio} from './studio-smoke-helpers.mjs';
const base=process.env.SMOKE_BASE??'http://127.0.0.1:4210/',output=path.resolve(process.env.SMOKE_ARTIFACTS??'output/playwright/archive-selectors');
await fs.mkdir(output,{recursive:true});
const profile=await fs.mkdtemp(path.join(output,'selectors-profile-')),errors=[],receipts=[];
let context,browser,page;
const state=()=>page.evaluate(()=>JSON.parse(window.render_game_to_text()).application);
const attach=async (ctx,existing)=>{const p=applySmokeTimeout(existing??await ctx.newPage());p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});p.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.failure()?.errorText+' '+r.url());});return p;};
const ready=()=>page.waitForFunction(()=>JSON.parse(window.render_game_to_text?.()??'{}').application?.ready);
const screenshot=async name=>{await page.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(false));await drawStudio(page);await page.screenshot({path:path.join(output,name+'.png')});await page.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(true));};
const reachable=async selectors=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);for(const s of selectors){const e=page.locator(s);await e.scrollIntoViewIfNeeded();assert.ok(await e.evaluate(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),s+' is reachable at 44px');}};
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const freeze=()=>page.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(true));
const live=()=>page.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(false));
const step=ms=>page.evaluate(ms=>window.advanceTime(ms),ms);
const waitForWater = () => page.waitForFunction(() => {
 const water = window.__GRAPHYSX_HOST__.world.getEntityObject('selector-native-water')?.children[0];
 const u = water?.material.uniforms;
 return u?.normalSampler.value.userData.sourceUrl === '/assets/selectors/car/tv3d-water-dudv-150.dds'
  && u.normalSampler.value.image.width === 256 && u.normalSampler.value.mipmaps.length === 9
  && u.mirrorReady.value === 1 && u.refractReady.value === 1;
});
async function checkWaterOptics() {
 await live();
 await waitForWater();
 const readPhase = () => page.evaluate(() => window.__GRAPHYSX_HOST__.world.getEntityObject('selector-native-water').children[0].material.uniforms.time.value);
 const phase = await readPhase();
 await step(500);
 assert.ok(Math.abs(await readPhase() - phase - .25) < 1e-6, 'a half-second advances the source flow by one quarter tile');
 const optics = await page.evaluate(async () => {
  const h = window.__GRAPHYSX_HOST__, api = window.__GRAPHYSX__;
  const surface = h.world.getEntityObject('selector-native-water').children[0];
  const u = surface.material.uniforms;
  const probe = (id, position, color) => ({ op: 'spawn', entity: {
   id, type: 'box', transform: {position}, geometry: {width: 2, height: 1.25, depth: 2},
   material: {color: '#000000', emissive: color, emissiveIntensity: 2},
  } });
  const ids = ['reflection-probe', 'refraction-probe'];
  const placed = api.transaction([
   probe(ids[0], [63, 406, 1], '#ff0000'),
   probe(ids[1], [67, 400, 1], '#00ff00'),
  ]);
  if (!placed.ok) throw Error(placed.error);
  h.frameView([65, 415, -15], [65, 402, 1], 0);
  const draw = () => new Promise(resolve => {
   const done = h.subscribeAfterRender(() => {
    done();
    const gl = h.renderer.getContext();
    // Both colored probes sit alongside the optical axis. Include their full distortion range.
    const width = Math.min(480, gl.drawingBufferWidth), height = Math.min(360, gl.drawingBufferHeight);
    const x = Math.floor((gl.drawingBufferWidth - width) / 2), y = Math.floor((gl.drawingBufferHeight - height) / 2);
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    resolve(pixels);
   });
   h.requestRender();
  });
  h.setRenderOnDemand(true);
  function read(target) {
   const pixels = new Uint8Array(target.width * target.height * 4);
   h.renderer.readRenderTargetPixels(target, 0, 0, target.width, target.height, pixels);
   let red = 0, green = 0;
   for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    if (r > 170 && g < 55 && b < 55) red++;
    if (g > 170 && r < 55 && b < 55) green++;
   }
   return {red, green};
  }
  let result, removed;
  try {
   const before = await draw();
   // The paused scene and camera are fixed while the shader samples a different DDS phase.
   u.time.value += .25;
   const after = await draw();
   let animatedPixels = 0;
   for (let i = 0; i < before.length; i += 4) {
    const delta = Math.max(Math.abs(before[i] - after[i]), Math.abs(before[i + 1] - after[i + 1]), Math.abs(before[i + 2] - after[i + 2]));
    animatedPixels += Number(delta >= 4);
   }
   result = {
    animatedPixels,
    extent: surface.geometry.parameters.width,
    repeat: u.size.value,
    normalSampleCount: new Set(u.normalSampler.value.image.data.filter((_, i) => i % 2 === 0)).size,
    reflected: read(surface.reflectionRenderTarget),
    refracted: read(surface.refractionRenderTarget),
   };
  } finally {
   removed = api.transaction(ids.map(id => ({op: 'remove', id})));
   h.setRenderOnDemand(false);
  }
  if (!removed.ok) throw Error(removed.error);
  return result;
 });
 assert.equal(optics.extent,4096);
 assert.equal(optics.repeat,16);
 assert.ok(optics.animatedPixels>150,'changing only the DDS phase shifts the actual rendered water pixels: '+JSON.stringify(optics));
 assert.ok(optics.normalSampleCount>50,'the original DDS is sampled as signed slopes');
 assert.ok(optics.reflected.red>30&&optics.reflected.green===0,JSON.stringify(optics));
 assert.ok(optics.refracted.green>30&&optics.refracted.red===0,JSON.stringify(optics));
 await page.click('[data-selector-frame]');
 await freeze();
 return optics;
}
// Project actual decoded mesh vertices rather than trusting a requested camera pose.
const projected=ids=>page.evaluate(ids=>{const h=window.__GRAPHYSX_HOST__,v=h.camera.position.clone(),points=[];for(const id of ids)h.world.getEntityObject(id)?.traverse(o=>{const p=o.geometry?.attributes.position;if(p)for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).project(h.camera);points.push([v.x,v.y,v.z]);}});return {minX:Math.min(...points.map(p=>p[0])),maxX:Math.max(...points.map(p=>p[0])),minY:Math.min(...points.map(p=>p[1])),maxY:Math.max(...points.map(p=>p[1]))};},ids);
try{
 context=await launchPersistentSmokeContext(profile,{viewport:{width:1440,height:960},reducedMotion:'no-preference'});page=await attach(context);
 await page.goto(new URL('?intro=0',base).href);await page.click('.gx-go-archive');await page.click('[data-scene-id="archive-sky-selector"]');await ready();
 assert.equal((await state()).id,'sky-selector');assert.equal(await page.locator('[data-sky-id]').count(),5);await reachable(['[data-selector-home]','[data-selector-studio]','[data-sky-id="clearblue"]']);
 await freeze();const models=await page.evaluate(()=>window.__GRAPHYSX__.query({tag:'sky-selector-icon'}));assert.equal(models.length,5);assert.ok(models.every(m=>m.asset.status==='ready'&&Math.abs(Math.hypot(m.position[0],m.position[2])-125)<.001));
 const rotation=models[0].rotationDegrees[1];await step(200);assert.ok(Math.abs((await state()).entities.find(e=>e.id===models[0].id).rotationDegrees[1]-rotation+10)<.02);
 await screenshot('sky-selector');
 // Click a rendered cube, then trace consecutive rendered frames during the real zoom.
 const id='selector-icon-clearblue';const point=await page.evaluate(id=>{const h=window.__GRAPHYSX_HOST__,o=h.world.getEntityObject(id),v=h.camera.position.clone();o.getWorldPosition(v);v.project(h.camera);return {x:(v.x+1)*innerWidth/2,y:(1-v.y)*innerHeight/2};},id);
 await page.mouse.click(point.x,point.y);assert.equal((await state()).pendingSky,'clearblue');const stopped=(await state()).entities.find(e=>e.id===id).rotationDegrees;
 const clicked=models.find(model=>model.id===id);
 const start=(await state()).camera.position;
 await step(200);
 const firstChase=(await state()).camera;
 assert.ok(distance(firstChase.target,clicked.position)<.001);
 const factor=(1-2/60)**12;
 assert.ok(distance(firstChase.position,start.map((v,i)=>clicked.position[i]+(v-clicked.position[i])*factor))<.001);
 assert.deepEqual((await state()).entities.find(e=>e.id===id).rotationDegrees,stopped,'cubes stop while entering the selected sky');
 await page.evaluate(()=>{window.__selectorZoom=[];const h=window.__GRAPHYSX_HOST__,stop=h.subscribeAfterRender(delta=>{const a=JSON.parse(window.render_game_to_text()).application;window.__selectorZoom.push({delta,phase:a.phase,camera:h.camera.position.toArray()});if(a.phase==='panorama')stop();});});await live();await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.phase==='panorama');
 const trace=await page.evaluate(()=>window.__selectorZoom);await fs.writeFile(path.join(output,'zoom-frames.json'),JSON.stringify(trace));const zoom=trace.filter(s=>s.phase==='zooming');assert.ok(zoom.length>=3,'zoom is sampled in the actual render loop');assert.ok(zoom.slice(1).every((s,i)=>distance(s.camera,zoom[i].camera)>.00001),'zoom advances every rendered frame');
 assert.equal((await state()).activeSky,'clearblue');await freeze();assert.equal((await state()).paused,false,'source rotation resumes after entering the panorama');await screenshot('sky-panorama');
 for(const sky of ['skyx','clearnight','lostvalley','winter']){await page.click('[data-selector-icons]');await page.click('[data-sky-id="'+sky+'"]');await step(850);assert.equal((await state()).phase,"zooming");await step(1800);assert.equal((await state()).activeSky,sky);assert.equal((await state()).phase,'panorama');}
 await page.click('[data-selector-orbit]');const still=(await state()).camera.position;await step(200);assert.ok(distance(still,(await state()).camera.position)<.001);
 await page.click('[data-selector-orbit]');await step(200);assert.ok(distance(still,(await state()).camera.position)>.1);receipts.push({nativeSkyIcons:5,actualCubeClick:true,perRenderZoom:zoom.length,allPanoramas:true,orbitToggle:true});console.log('PASS five native panoramas, actual cube click and per-render zoom');
 await page.click('[data-selector-garage]');await ready();assert.equal(new URL(page.url()).searchParams.get('sky'),'winter');assert.equal((await state()).activeSky,'winter');await freeze();
 const parts=(await state()).entities.filter(e=>e.tags.includes('selector-car-part'));assert.equal(parts.length,5);assert.ok(parts.every(p=>p.asset.status==='ready'));assert.equal((await state()).nativeCarConfirmation,false);
 assert.equal((await state()).entities.find(e=>e.id==='selector-native-water').visible,true);
 const optics=await checkWaterOptics();receipts.push({sourceWater:optics});
 await screenshot('car-native-water');await live();await page.click('[data-selector-native]');
 await page.waitForFunction(()=>{const p=window.__GRAPHYSX_HOST__.camera.position;return Math.hypot(p.x-75,p.y-500,p.z+50)<.01;});
 await screenshot('car-native-water-original-view');
 await page.click('[data-selector-frame]');await page.click('[data-selector-water]');
 assert.equal((await state()).entities.find(e=>e.id==='selector-native-water').visible,false);
 assert.equal((await state()).entities.find(e=>e.id==='selector-modern-water').visible,true);
 await screenshot('car-selector');await page.click('[data-selector-water]');
 assert.equal((await state()).entities.find(e=>e.id==='selector-native-water').visible,true);
 console.log('PASS DDS-derived ripples and clipped reflection/refraction targets',JSON.stringify(optics));
 await page.evaluate(()=>{const a=window.__GRAPHYSX__;const r=a.spawn({id:'keep-selector-prop',type:'box',transform:{position:[29,407,5]},material:{color:'#d08d60'}});if(!r.ok)throw Error(r.error);});
 await live();await page.click('[data-selector-drop]');await ready();await freeze();const high=(await state()).entities.find(e=>e.id==='selector-impreza').position[1];assert.ok(high>490);await step(1000);const falling=(await state()).entities.find(e=>e.id==='selector-impreza');assert.ok(falling.position[1]<high-3&&falling.physics.linearVelocity[1]<-5,'real solver performs native-height drop');
 await step(5000);const low=(await state()).entities.find(e=>e.id==='selector-impreza');assert.ok(low.position[1]>399&&low.position[1]<425,'car lands on recovered terrain');assert.ok((await state()).camera.target.every((v,i)=>Math.abs(v-low.position[i])<.01),'drop camera follows actual physical body');assert.equal(await page.evaluate(()=>window.__GRAPHYSX__.query({ids:['keep-selector-prop']}).length),1);
 await page.click('[data-selector-frame]');await screenshot('car-landed');
 await page.click('[data-selector-free]');await live();const before=(await state()).camera.position;await page.keyboard.down('KeyW');await page.waitForTimeout(250);await page.keyboard.up('KeyW');assert.ok(distance(before,(await state()).camera.position)>.1);assert.deepEqual((await state()).held,[]);
 await page.keyboard.down('KeyE');await page.waitForTimeout(150);await page.evaluate(()=>window.dispatchEvent(new Event('blur')));await page.keyboard.up('KeyE');assert.deepEqual((await state()).held,[]);
 const targetBefore=(await state()).camera.target;await page.mouse.move(800,320);await page.mouse.down();await page.mouse.move(850,345,{steps:5});await page.mouse.up();assert.ok(distance(targetBefore,(await state()).camera.target)>.1);
 const cameraBefore=(await state()).camera.position;await page.setViewportSize({width:1360,height:900});await drawStudio(page);assert.ok(distance(cameraBefore,(await state()).camera.position)<.001,'resize does not override a free camera');await page.keyboard.press('Escape');assert.equal((await state()).freeCamera,false);receipts.push({singleNativeCar:true,sourceDDS:true,physicalDrop:true,preservedProp:true,liveFreeCamera:true,releaseAndResize:true});console.log('PASS native car, DDS, real drop, preserved edits and live free camera');
 await page.click('[data-selector-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();assert.equal(await page.locator('.gx-selectors').count(),0);assert.equal(await page.evaluate(()=>window.__GRAPHYSX__.state().paused),true);
 await page.evaluate(()=>{const r=window.__GRAPHYSX__.update('keep-selector-prop',{material:{color:'#9d684a'}});if(!r.ok)throw Error(r.error);});const expected=await sceneDocument(page);await namedSave(page,'Native selectors QA');const savedUrl=page.url();await screenshot('car-studio');await context.close();context=null;
 context=await launchPersistentSmokeContext(profile,{viewport:{width:1440,height:960},reducedMotion:'reduce'});page=await attach(context);await page.goto(savedUrl);await page.locator('.gx-studio-simple:not([hidden])').waitFor();await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).studio?.savedName==='Native selectors QA');await page.waitForFunction(()=>window.__GRAPHYSX__.query({tag:'selector-car-part'}).every(e=>e.asset.status==='ready'));
 await waitForWater();
 const reopened=await sceneDocument(page);assert.deepEqual(canonicalScene(reopened),canonicalScene(expected),'disk process restart preserves full edited source scene and sky');await fs.writeFile(path.join(output,'saved-document.json'),JSON.stringify(expected));await fs.writeFile(path.join(output,'reopened-document.json'),JSON.stringify(reopened));
 const box=await projected(['selector-impreza']);assert.ok(box.maxX-box.minX>.12&&box.maxY-box.minY>.12,'cold Studio frames real car rather than 4096-unit water');await screenshot('car-cold-studio');receipts.push({editedSave:true,diskProcessRestart:true,exactDocument:true,coldCarFraming:box});console.log('PASS exact edited document after disk restart and cold Studio framing');
 await page.goto(new URL('?app=sky-selector&intro=0',base).href);await ready();await page.focus('[data-sky-id="lostvalley"]');await page.keyboard.press('Enter');assert.equal((await state()).activeSky,'lostvalley');await page.click('[data-selector-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();
 const skyDocument=await sceneDocument(page);await namedSave(page,'Five native skies QA');const skyUrl=page.url();await context.close();context=null;
 context=await launchPersistentSmokeContext(profile,{viewport:{width:1440,height:960},reducedMotion:'reduce'});page=await attach(context);await page.goto(skyUrl);await page.locator('.gx-studio-simple:not([hidden])').waitFor();await page.waitForFunction(()=>window.__GRAPHYSX__.query({tag:'sky-selector-icon'}).filter(e=>e.asset.status==='ready').length===5);
 assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(skyDocument),'selected sky and all five cube models survive a second disk process restart');await screenshot('sky-cold-studio');receipts.push({keyboardSkyChoice:true,skyDiskProcessRestart:true,exactSkyDocument:true});
 await page.goto(new URL('?app=car-selector&intro=0',base).href);await ready();
 const defaultGarage=page;
 await freeze();
 await page.locator('.gx-selectors-card summary').click();
 await reachable(['[data-selector-terrain]']);
 const popup=context.waitForEvent('page');
 await page.click('[data-selector-terrain]');
 page=await attach(context,await popup);
 await ready();await freeze();
 assert.equal(new URL(page.url()).searchParams.get('terrain'),'tv3d');
 assert.equal(await defaultGarage.evaluate(()=>window.__GRAPHYSX__.exportDocument().id),'archive-car-selector');
 await defaultGarage.close();
 const native=await page.evaluate(()=>{
  const h=window.__GRAPHYSX_HOST__,api=window.__GRAPHYSX__;
  const land=h.world.getEntityObject('selector-terrain');
  let geometry;
  land.traverse(o=>{if(o.isMesh)geometry=o.geometry;});
  return {id:api.exportDocument().id,min:geometry.boundingBox.min.toArray(),max:geometry.boundingBox.max.toArray(),
   carY:api.query({ids:['selector-impreza']})[0].position[1],kind:api.query({ids:['selector-terrain']})[0].type};
 });
 assert.equal(native.id,'archive-car-selector-tv3d');
 assert.equal(native.kind,'model');
 assert.deepEqual(native.min,[-50,10.44444465637207,-25550]);
 assert.deepEqual(native.max,[25550,255,50]);
 assert.ok(native.carY>441&&native.carY<445,'car rests at the recovered native ground height');
 await live();await page.click('[data-selector-native]');await screenshot('car-tv3d-terrain-native-view');
 await page.click('[data-selector-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();
 const nativeDocument=await sceneDocument(page);
 await namedSave(page,'Garage TV3D terrain QA');
 const nativeSave=page.url();
 await context.close();context=null;
 context=await launchPersistentSmokeContext(profile,{viewport:{width:1440,height:960},reducedMotion:'reduce'});
 page=await attach(context);await page.goto(nativeSave);await page.locator('.gx-studio-simple:not([hidden])').waitFor();
 await page.waitForFunction(()=>window.__GRAPHYSX__.query({ids:['selector-terrain']})[0]?.asset?.status==='ready');
 assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(nativeDocument),'native relief keeps its asset and collider after a disk restart');
 await screenshot('car-tv3d-terrain-studio');
 receipts.push({nativeTerrain:native,nativeTerrainStudioRestart:true,isolatedGarageTab:true});
 console.log('PASS exact TV3D relief, independent Garage tab and Studio disk reload',JSON.stringify(native));
 await context.close();context=null;browser=await launchSmokeBrowser();
 for(const kind of ['sky-selector','car-selector'])for(const viewport of [{width:390,height:844},{width:320,height:720},{width:844,height:390}]){
  context=await browser.newContext({viewport,reducedMotion:'reduce'});page=await attach(context);await page.goto(new URL('?app='+kind+'&intro=0',base).href);await ready();await screenshot(kind+'-'+viewport.width);await reachable(['[data-selector-home]','[data-selector-studio]','[data-selector-frame]','[data-selector-native]']);
  if(kind==='sky-selector'){assert.equal((await state()).paused,true);await page.click('[data-sky-id="lostvalley"]');assert.equal((await state()).phase,'panorama');assert.equal((await state()).orbiting,false);await reachable(['[data-selector-icons]','[data-selector-orbit]','[data-selector-garage]']);await screenshot('panorama-'+viewport.width);}
  else{if(viewport.width===390){await live();await waitForWater();await reachable(['[data-selector-water]']);await freeze();}await page.click('[data-selector-free]');await reachable(['[data-selector-inspect]','[data-selector-move="KeyW"]','[data-selector-move="KeyE"]']);const rect=await page.locator('[data-selector-move="KeyW"]').boundingBox();await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();await page.waitForTimeout(100);assert.ok((await state()).held.includes('KeyW'));await page.mouse.up();assert.deepEqual((await state()).held,[]);await screenshot('free-camera-'+viewport.width);}
  receipts.push({kind,viewport,reachable:true,reducedMotion:true});await context.close();context=null;
 }
 assert.deepEqual(errors,[]);await fs.writeFile(path.join(output,'archive-selectors.json'),JSON.stringify({passed:true,errors,receipts},null,2));console.log('PASS source selectors, Studio persistence, 320/390/844 layouts and input release');
}catch(error){if(page&&!page.isClosed()){await page.screenshot({path:path.join(output,'failure.png')}).catch(()=>{});await fs.writeFile(path.join(output,'failure-state.json'),JSON.stringify(await state().catch(()=>null),null,2));}throw error;}finally{await context?.close();await browser?.close();}
