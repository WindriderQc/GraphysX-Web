import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {startSceneStore} from '../server/scene-store.mjs';
import {launchSmokeBrowser,applySmokeTimeout} from './smoke-harness.mjs';
import {sceneDocument,canonicalScene,drawStudio,namedSave} from './studio-smoke-helpers.mjs';
const base=process.env.SMOKE_BASE??'http://127.0.0.1:4274/',output=path.resolve(process.env.SMOKE_ARTIFACTS??'output/playwright/native-gameplay-lifecycle');await fs.mkdir(output,{recursive:true});
const browser=await launchSmokeBrowser(),errors=[],receipts=[],captures=[];let page,store,scratch;
try{
 scratch=await fs.mkdtemp(path.join(tmpdir(),'native-games-store-'));
 const datalakeDir=path.join(scratch,'datalake');await fs.mkdir(datalakeDir);
 store=await startSceneStore({host:'127.0.0.1',port:0,dir:path.join(scratch,'scenes'),assetDir:path.join(scratch,'assets'),resultsDir:path.join(scratch,'results'),datalakeDir,token:''});
 // An answering store can exist before Games opens, or arrive after the app mounts.
 // Both use the actual scene browser and real pointer/Studio/save controls.
 for(const timing of ['before','after'])for(const viewport of [{width:1280,height:720},{width:390,height:844}]){
  const context=await browser.newContext({viewport,reducedMotion:'reduce'});page=applySmokeTimeout(await context.newPage());page.on('pageerror',e=>errors.push(e.message));
  let release;const held=new Promise(resolve=>{release=resolve;});
  // Keep the browser fixture same-origin, including public HTTPS reception. Every
  // response comes from this disposable real store, never the production store.
  const fixture=new URL('/__native-gameplay-store',base);
  await page.route(fixture.href+'/**',async route=>{
   const request=new URL(route.request().url()),suffix=request.pathname.slice(fixture.pathname.length)+request.search;
   if(timing==='after'&&request.pathname.endsWith('/scenes'))await held;
   const response=await route.fetch({url:store.url+suffix});await route.fulfill({response});
  });
  const url=new URL('?intro=0',base);url.searchParams.set('store',fixture.href);
  await page.goto(url.href);
  const welcome = page.locator('.gx-welcome--center');
  const startupError = page.locator('[aria-labelledby="gx-startup-error-title"]');
  await welcome.or(startupError).waitFor();
  if (await startupError.isVisible()) {
   throw Error('Home startup failed: ' + await startupError.locator('details p').textContent());
  }
  await welcome.waitFor();
  if(timing==='before'){await page.waitForFunction(()=>Boolean(window.__GRAPHYSX_SCENE_BROWSER__));assert.equal(await page.locator('.gx-sb').isVisible(),true,'fixture store is mounted before the game');}
  await page.click('.gx-go-games');await page.locator('.gx-shelf-collections').getByRole('button',{name:/^Archives/}).click();await page.fill('.gx-shelf-search','Petits jeux');await page.locator('[data-course-id="archive-native-games"]').click();
  await page.waitForFunction(()=>{const a=JSON.parse(window.render_game_to_text()).application;return a?.id==='native-games'&&a.ready;});
  release();await page.waitForFunction(()=>Boolean(window.__GRAPHYSX_SCENE_BROWSER__));
  await page.evaluate(()=>{window.__GRAPHYSX__.pause(true);window.__GRAPHYSX_HOST__.setRenderOnDemand(true);window.__GRAPHYSX_HOST__.requestRender();});
  assert.equal(await page.locator('.gx-sb').isVisible(),false,'the store cedes its chrome while the source application owns the scene');
  const button=page.locator('[data-ng-studio]');assert.ok(await button.evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('[data-ng-studio]')===e;}),'the ordinary Studio button receives the actual pointer');
  const shot=async suffix=>{await page.evaluate(()=>window.__GRAPHYSX_HOST__.requestRender());await drawStudio(page);const name=`native-gameplay-store-${timing}-${viewport.width}-${suffix}.png`;await page.screenshot({path:path.join(output,name)});captures.push(name);};
  await shot('source');await button.click();await page.locator('.gx-studio-simple:not([hidden])').waitFor();assert.equal(await page.locator('.gx-native-games').count(),0);
  assert.equal((await sceneDocument(page)).rules.presentation.sourceId,'scene3d-suzanne1');
  await drawStudio(page);
  const framed=await page.evaluate(()=>{
   const host=window.__GRAPHYSX_HOST__,object=host.world.getEntityObject('suzanne1-floor'),points=[];
   host.world.group.updateWorldMatrix(true,true);host.camera.updateMatrixWorld();object.geometry.computeBoundingBox();const b=object.geometry.boundingBox;
   for(const x of [b.min.x,b.max.x])for(const y of [b.min.y,b.max.y])for(const z of [b.min.z,b.max.z]){
    const p=object.localToWorld(object.position.clone().set(x,y,z)).project(host.camera),px=(p.x+1)*innerWidth/2,py=(1-p.y)*innerHeight/2;
    points.push({x:px,y:py,depth:p.z,clear:Boolean(document.elementFromPoint(px,py)?.closest('canvas'))});
   }
   return points;
  });
  assert.ok(framed.every(p=>p.depth>-1&&p.depth<1&&p.clear),'the recovered board is framed inside the uncovered Studio viewport: '+JSON.stringify(framed));
  await namedSave(page,`Source store ${timing} ${viewport.width}`);await shot('studio');
  receipts.push({name:`store-${timing}-${viewport.width}`,storeMounted:true,sourceChromeHidden:true,realStudioPointer:true,studioFramed:true,framed,namedSave:true,viewport});await context.close();
 }
 for(const name of ['foreign-same-id','edited-before-source','studio-before-source','foreign-after-ready','source-error','unity-foreign','unity-studio']){
  const unity=name.startsWith('unity-'),context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'});page=applySmokeTimeout(await context.newPage());page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({name,unity})=>{const actual=fetch.bind(window);window.fetch=async(...args)=>{const r=await actual(...args);if(String(args[0]).includes(unity?'/assets/ports/archive-ballz18.json':'/assets/ports/native-gameplay-v2.json')){window.__nativeHeld=(window.__nativeHeld??0)+1;await new Promise(resolve=>{window.__releaseNative=resolve;});if(name==='source-error'&&!window.__nativeRetried){window.__nativeRetried=true;return new Response('{}',{status:503});}}return r;};},{name,unity});
  await page.goto(new URL('?app=native-games&profile='+(unity?'unity-ballz18':'scene3d-suzanne1')+'&intro=0',base).href);await page.waitForFunction(()=>window.__nativeHeld);
  if(name==='foreign-after-ready'){await page.evaluate(()=>window.__releaseNative());await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.ready);}
  if(['foreign-same-id','foreign-after-ready','unity-foreign'].includes(name))await page.evaluate(unity=>{const r=window.__GRAPHYSX__.create({schema:'graphysx.agent-world/v2',id:'native-gameplay-'+(unity?'unity-ballz18':'scene3d-suzanne1'),label:'Keep foreign source ID',entities:[{id:'keep-foreign',type:'box'}]});if(!r.ok)throw Error(r.error);},unity);
  if(name==='edited-before-source')await page.evaluate(()=>{const r=window.__GRAPHYSX__.spawn({id:'keep-authored',type:'box'});if(!r.ok)throw Error(r.error);});
  const keep=await sceneDocument(page),studio=name==='studio-before-source'||name==='unity-studio';
  if(studio){await page.click('[data-ng-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();}
  if(name!=='foreign-after-ready')await page.evaluate(()=>window.__releaseNative());
  if(!studio)await page.waitForFunction(name=>{const a=JSON.parse(window.render_game_to_text()).application;return name==='source-error'?document.querySelector('[data-ng-retry]')?.hidden===false:a.phase==='foreign';},name);
  await drawStudio(page);assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(keep));
  if(!studio&&name!=='source-error'){assert.equal(await page.locator('[data-ng-play]').isDisabled(),true);await page.click('[data-ng-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();}
  if(name==='source-error'){await page.click('[data-ng-retry]');await page.waitForFunction(()=>window.__nativeHeld===2);await page.evaluate(()=>window.__releaseNative());await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.ready);receipts.push({name,retryRecovers:true});}
  else {await page.keyboard.press('ArrowRight');assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(keep));receipts.push({name,exactScenePreserved:true});}
  await context.close();
 }
 assert.deepEqual(errors,[]);await fs.writeFile(path.join(output,'native-gameplay-lifecycle.json'),JSON.stringify({passed:true,base,errors,receipts,captures},null,2));console.log('PASS four answering-store Games/Studio/save entries and seven source/Unity/disposal/retry/ownership fences');
}catch(error){if(page&&!page.isClosed())await page.screenshot({path:path.join(output,'native-gameplay-lifecycle-failure.png')}).catch(()=>{});throw error;}finally{await browser.close();await store?.close();if(scratch){assert.ok(path.resolve(scratch).startsWith(path.resolve(tmpdir())+path.sep+'native-games-store-'));await fs.rm(scratch,{recursive:true,force:true});}}
