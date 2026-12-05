import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {launchSmokeBrowser,applySmokeTimeout} from './smoke-harness.mjs';
import {sceneDocument,canonicalScene,drawStudio} from './studio-smoke-helpers.mjs';
const base=process.env.SMOKE_BASE??'http://127.0.0.1:4274/',output=path.resolve(process.env.SMOKE_ARTIFACTS??'output/playwright/native-particles-lifecycle');await fs.mkdir(output,{recursive:true});
const browser=await launchSmokeBrowser(),errors=[],receipts=[];let page;
try{
 for(const name of ['foreign-same-id','edited-before-source','studio-before-source','foreign-after-ready','source-error']){
  const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'});page=applySmokeTimeout(await context.newPage());page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(name=>{const actual=fetch.bind(window);window.fetch=async(...args)=>{const r=await actual(...args);if(String(args[0]).includes('/assets/ports/native-particles-v2.json')){window.__particlesHeld=true;await new Promise(resolve=>{window.__releaseParticles=resolve;});if(name==='source-error')return new Response('{}',{status:503});}return r;};},name);
  await page.goto(new URL('?app=native-particles&intro=0',base).href);await page.waitForFunction(()=>window.__particlesHeld);
  if(name==='foreign-after-ready'){await page.evaluate(()=>window.__releaseParticles());await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.ready);}
  if(name==='foreign-same-id'||name==='foreign-after-ready')await page.evaluate(()=>{const r=window.__GRAPHYSX__.create({schema:'graphysx.agent-world/v2',id:'archive-native-particles',label:'Keep foreign scene',entities:[{id:'keep-foreign',type:'box'}]});if(!r.ok)throw Error(r.error);});
  if(name==='edited-before-source')await page.evaluate(()=>{const r=window.__GRAPHYSX__.spawn({id:'keep-pre-source',type:'box'});if(!r.ok)throw Error(r.error);});
  const keep=await sceneDocument(page);
  if(name==='studio-before-source'){await page.click('[data-fx-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();}
  if(name!=='foreign-after-ready')await page.evaluate(()=>window.__releaseParticles());
  if(name!=='studio-before-source')await page.waitForFunction(name=>{const a=JSON.parse(window.render_game_to_text()).application;return name==='source-error'?a.phase==='notice':a.phase==='foreign';},name);
  await drawStudio(page);assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(keep));
  if(name!=='studio-before-source'){assert.equal(await page.locator('[data-fx-restart]').isDisabled(),true);await page.click('[data-fx-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();}
  await page.keyboard.press('ArrowRight');assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(keep));receipts.push({name,exactScenePreserved:true});await context.close();
 }
 const authoredContext=await browser.newContext({viewport:{width:1280,height:900}});page=applySmokeTimeout(await authoredContext.newPage());await page.goto(new URL('?app=native-particles&intro=0',base).href);await page.waitForFunction(()=>JSON.parse(window.render_game_to_text?.()??'{}').application?.ready);await page.selectOption('[data-fx-preset]','explosion_01');await page.evaluate(()=>{const a=window.__GRAPHYSX__,r=a.spawn({id:'keep-simulating',type:'box'});if(!r.ok)throw Error(r.error);a.pause(false);a.step(5);});await drawStudio(page);assert.equal(await page.evaluate(()=>window.__GRAPHYSX_HOST__.world.getClock().paused),false,'Completing a source effect must not pause an authored world');assert.ok((await sceneDocument(page)).entities.some(e=>e.id==='keep-simulating'));receipts.push({name:'authored-completion',simulationNotPaused:true});await authoredContext.close();
 assert.deepEqual(errors,[]);await fs.writeFile(path.join(output,'native-particles-lifecycle.json'),JSON.stringify({passed:true,base,errors,receipts},null,2));console.log('PASS five source/disposal/ownership fences and authored simulation ownership');
}catch(error){if(page&&!page.isClosed())await page.screenshot({path:path.join(output,'failure.png')}).catch(()=>{});throw error;}finally{await browser.close();}
