import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {launchSmokeBrowser,applySmokeTimeout} from './smoke-harness.mjs';
import {sceneDocument,canonicalScene,drawStudio} from './studio-smoke-helpers.mjs';
const base=process.env.SMOKE_BASE??'http://127.0.0.1:4274/',output=path.resolve(process.env.SMOKE_ARTIFACTS??'output/playwright/native-gameplay-lifecycle');await fs.mkdir(output,{recursive:true});
const browser=await launchSmokeBrowser(),errors=[],receipts=[];let page;
try{
 for(const name of ['foreign-same-id','edited-before-source','studio-before-source','foreign-after-ready','source-error','unity-foreign','unity-studio']){
  const unity=name.startsWith('unity-'),context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'});page=applySmokeTimeout(await context.newPage());page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({name,unity})=>{const actual=fetch.bind(window);window.fetch=async(...args)=>{const r=await actual(...args);if(String(args[0]).includes(unity?'/assets/ports/archive-ballz18.json':'/assets/ports/native-gameplay-v1.json')){window.__nativeHeld=(window.__nativeHeld??0)+1;await new Promise(resolve=>{window.__releaseNative=resolve;});if(name==='source-error'&&!window.__nativeRetried){window.__nativeRetried=true;return new Response('{}',{status:503});}}return r;};},{name,unity});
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
 assert.deepEqual(errors,[]);await fs.writeFile(path.join(output,'native-gameplay-lifecycle.json'),JSON.stringify({passed:true,base,errors,receipts},null,2));console.log('PASS seven source/Unity/disposal/retry/ownership fences');
}catch(error){if(page&&!page.isClosed())await page.screenshot({path:path.join(output,'native-gameplay-lifecycle-failure.png')}).catch(()=>{});throw error;}finally{await browser.close();}
