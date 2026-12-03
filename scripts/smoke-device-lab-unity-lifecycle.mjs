import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {launchSmokeBrowser,applySmokeTimeout} from './smoke-harness.mjs';
import {sceneDocument,canonicalScene} from './studio-smoke-helpers.mjs';
const base=process.env.SMOKE_BASE??'http://127.0.0.1:4274/',output=path.resolve(process.env.SMOKE_ARTIFACTS??'output/playwright/device-lab-unity-lifecycle');await fs.mkdir(output,{recursive:true});
const browser=await launchSmokeBrowser(),errors=[],receipts=[];let page;
const state=()=>page.evaluate(()=>JSON.parse(window.render_game_to_text()).application);
const ready=key=>page.waitForFunction(key=>{const a=JSON.parse(window.render_game_to_text?.()??'{}').application;return a?.ready&&a.view===key;},key);
try{
 for(const key of ['serialcomm','arduinoctrl'])for(const name of ['foreign-same-id','edited-before-source','studio-before-source','foreign-after-ready']){
  const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'});page=applySmokeTimeout(await context.newPage());page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await page.addInitScript(()=>{const actual=fetch.bind(window);window.fetch=async(...args)=>{const r=await actual(...args);if(String(args[0]).includes('/assets/ports/unity-device-scenes.json')){window.__unityHeld=true;await new Promise(resolve=>{window.__releaseUnity=resolve;});}return r;};});
  await page.goto(new URL('?app=device-lab&intro=0',base).href);await ready('bench');const previousCamera=await page.evaluate(()=>{const h=window.__GRAPHYSX_HOST__;return{fov:h.camera.fov,near:h.camera.near,far:h.camera.far,orbit:h.orbitEnabled};});await page.click(`[data-device-view="${key}"]`);await page.waitForFunction(()=>window.__unityHeld);
  if(name==='foreign-after-ready'){await page.evaluate(()=>window.__releaseUnity());await ready(key);}
  if(name==='foreign-same-id'||name==='foreign-after-ready')await page.evaluate(key=>{const r=window.__GRAPHYSX__.create({schema:'graphysx.agent-world/v2',id:'archive-unity-'+key,label:'Keep foreign native scene',entities:[{id:'keep-foreign',type:'box'}]});if(!r.ok)throw Error(r.error);},key);
  if(name==='edited-before-source')await page.evaluate(()=>{const r=window.__GRAPHYSX__.spawn({id:'keep-before-source',type:'box'});if(!r.ok)throw Error(r.error);});
  const keep=await sceneDocument(page);
  if(name==='studio-before-source'){await page.click('[data-device-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();}
  if(name!=='foreign-after-ready')await page.evaluate(()=>window.__releaseUnity());
  if(name!=='studio-before-source')await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.phase==='foreign');
  await page.waitForTimeout(150);assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(keep));
  if(name!=='studio-before-source'){assert.equal((await state()).ready,false);assert.equal(await page.locator('[data-unity-connect]').isDisabled(),true);await page.click('[data-device-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();}
  await page.keyboard.press('ArrowRight');assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(keep));
  if(name==='studio-before-source'){const after=await page.evaluate(()=>{const h=window.__GRAPHYSX_HOST__;return{fov:h.camera.fov,near:h.camera.near,far:h.camera.far,orbit:h.orbitEnabled};});assert.deepEqual(after,previousCamera);}
  receipts.push({key,name,exactDocumentPreserved:true});await context.close();
 }
 // Clean interaction can change compositions; an authored bench cannot be replaced.
 const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'});page=applySmokeTimeout(await context.newPage());await page.goto(new URL('?app=device-lab&intro=0',base).href);await ready('bench');
 for(const key of ['serialcomm','arduinoctrl','bench']){await page.click(`[data-device-view="${key}"]`);await ready(key);if(key!=='bench'){await page.click('[data-unity-connect]');await page.click('[data-device-frame]');}}
 await page.evaluate(()=>{const r=window.__GRAPHYSX__.spawn({id:'keep-bench-edit',type:'sphere'});if(!r.ok)throw Error(r.error);});const keep=await sceneDocument(page);await page.click('[data-device-view="serialcomm"]');assert.equal((await state()).view,'bench');assert.match(await page.locator('[data-device-notice]').innerText(),/Studio/);assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(keep));receipts.push({cleanSwitches:3,editedBenchPreserved:true});await context.close();
 assert.deepEqual(errors,[]);await fs.writeFile(path.join(output,'device-lab-unity-lifecycle.json'),JSON.stringify({passed:true,base,errors,receipts},null,2));console.log('PASS eight native-source ownership fences, detached Studio inputs, camera preservation and authored-view guard');
}catch(error){if(page&&!page.isClosed())await page.screenshot({path:path.join(output,'failure.png')}).catch(()=>{});throw error;}finally{await browser.close();}
