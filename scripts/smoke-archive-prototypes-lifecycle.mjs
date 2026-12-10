import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {launchSmokeBrowser,applySmokeTimeout} from './smoke-harness.mjs';
import {sceneDocument,canonicalScene} from './studio-smoke-helpers.mjs';
const base=process.env.SMOKE_BASE??'http://127.0.0.1:4210/',output=path.resolve(process.env.SMOKE_ARTIFACTS??'output/playwright/archive-prototypes-lifecycle');await fs.mkdir(output,{recursive:true});
const browser=await launchSmokeBrowser(),errors=[],receipts=[];
let activeCase = '';
try{for(const kind of ['blender-level1','spline-flight'])for(const name of ['foreign-same-id','edited-before-source','studio-before-source','studio-live-camera']){
 activeCase = `${kind} / ${name}`;
 const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'no-preference'}),page=applySmokeTimeout(await context.newPage());page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.failure()?.errorText+' '+r.url());});
 await page.addInitScript(()=>{const actual=fetch.bind(window);window.fetch=async(...args)=>{const r=await actual(...args);if(String(args[0]).includes('/assets/ports/archive-prototypes-v2.json')){window.__sourceHeld=true;await new Promise(resolve=>{window.__releaseSource=resolve;});}return r;};});
 await page.goto(new URL('?app='+kind+'&intro=0',base).href);await page.waitForFunction(()=>window.__sourceHeld);
 if(name==='foreign-same-id')await page.evaluate(kind=>{const r=window.__GRAPHYSX__.create({schema:'graphysx.agent-world/v2',id:'archive-'+kind,label:'Keep foreign document',entities:[{id:'keep-foreign',type:'box'}]});if(!r.ok)throw Error(r.error);},kind);
 if(name==='edited-before-source')await page.evaluate(()=>{const r=window.__GRAPHYSX__.spawn({id:'keep-authored',type:'box',material:{color:'#83a16b'}});if(!r.ok)throw Error(r.error);});
 if(name==='studio-live-camera'){
  await page.evaluate(()=>window.__releaseSource());await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application?.ready);await page.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(true));
  await page.click(kind==='spline-flight'?'[data-prototype-follow]':'[data-prototype-native]');
 }
 const expected=await sceneDocument(page);
 if(name==='studio-before-source'||name==='studio-live-camera'){await page.click('[data-prototype-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();}
 if(name!=='studio-live-camera')await page.evaluate(()=>window.__releaseSource());await page.waitForTimeout(300);assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(expected));
 if(name==='foreign-same-id'||name==='edited-before-source'){assert.equal(await page.evaluate(()=>JSON.parse(window.render_game_to_text()).application.phase),'foreign');await page.click('[data-prototype-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(expected));}
 assert.equal(await page.locator('.gx-prototypes').count(),0);const pose=await page.evaluate(()=>{const h=window.__GRAPHYSX_HOST__;h.setOrbitEnabled(false);h.frameView([9,8,21],[0,0,0],0);h.setFramesSuspended(false);return h.camera.position.toArray();});await page.waitForTimeout(180);const after=await page.evaluate(()=>window.__GRAPHYSX_HOST__.camera.position.toArray());assert.ok(after.every((v,i)=>Math.abs(v-pose[i])<1e-9),'Disposed app cannot overwrite Studio camera');
 receipts.push({kind,name,preserved:true});await page.screenshot({path:path.join(output,kind+'-'+name+'.png')});await context.close();
 }assert.deepEqual(errors,[]);await fs.writeFile(path.join(output,'archive-prototypes-lifecycle.json'),JSON.stringify({passed:true,errors,receipts},null,2));console.log('PASS both prototype late-source, revision, foreign-world and camera ownership fences');
} catch (error) {
 // Print the recorded request failure before the locator timeout hides its cause.
 console.error('Prototype lifecycle failure in ' + activeCase, [...new Set(errors)].slice(-12));
 throw error;
} finally { await browser.close(); }
