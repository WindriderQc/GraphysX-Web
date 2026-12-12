import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {launchSmokeBrowser,applySmokeTimeout} from './smoke-harness.mjs';
import {sceneDocument,canonicalScene} from './studio-smoke-helpers.mjs';
const base=process.env.SMOKE_BASE??'http://127.0.0.1:4210/',output=path.resolve(process.env.SMOKE_ARTIFACTS??'output/playwright/xml-worlds-lifecycle');await fs.mkdir(output,{recursive:true});
const browser=await launchSmokeBrowser(),errors=[],receipts=[];
try{for(const name of ['foreign-same-id','studio-before-source']){
 const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'}),page=applySmokeTimeout(await context.newPage());page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.failure()?.errorText+' '+r.url());});
 await page.addInitScript(()=>{const actual=fetch.bind(window);window.fetch=async(...args)=>{const response=await actual(...args);if(String(args[0]).includes('/assets/ports/archive-xml-worlds-v2.json')){window.__sourceHeld=true;await new Promise(resolve=>{window.__releaseSource=resolve;});}return response;};});
 await page.goto(new URL('?app=xml-worlds&intro=0',base).href);await page.waitForFunction(()=>window.__sourceHeld);
 if(name==='foreign-same-id'){await page.evaluate(()=>{const r=window.__GRAPHYSX__.create({schema:'graphysx.agent-world/v2',id:'archive-xml-worlds',label:'Keep foreign document',entities:[{id:'keep-foreign',type:'box'}]});if(!r.ok)throw Error(r.error);});const expected=await sceneDocument(page);await page.evaluate(()=>window.__releaseSource());await page.waitForTimeout(300);assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(expected));await page.click('[data-xml-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(expected));}
 else{const expected=await sceneDocument(page);await page.click('[data-xml-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();await page.evaluate(()=>window.__releaseSource());await page.waitForTimeout(300);assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(expected));assert.equal(await page.locator('.gx-revival').count(),0);}
 await page.screenshot({path:path.join(output,'xml-lifecycle-'+name+'.png')});receipts.push({name,preserved:true});await context.close();
 }assert.deepEqual(errors,[]);await fs.writeFile(path.join(output,'xml-worlds-lifecycle.json'),JSON.stringify({passed:true,errors,receipts},null,2));console.log('PASS XML late-source and Studio disposal fences, with no browser errors');}finally{await browser.close();}
