import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchPersistentSmokeContext,applySmokeTimeout} from './smoke-harness.mjs';
import {namedSave,sceneDocument,canonicalScene,drawStudio,readStoredScene} from './studio-smoke-helpers.mjs';
const base=process.env.SMOKE_BASE??'http://127.0.0.1:4210/',output=path.resolve(process.env.SMOKE_ARTIFACTS??'output/playwright/device-lab');await fs.mkdir(output,{recursive:true});
const profile=await fs.mkdtemp(path.join(output,'device-profile-')),errors=[],receipts=[];let context,page;
const attach=async()=>{page=applySmokeTimeout(await context.newPage());page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.failure()?.errorText+' '+r.url());});await page.addInitScript(()=>{window.__deviceHardwareCalls=[];for(const name of ['serial','usb','hid'])Object.defineProperty(navigator,name,{configurable:true,value:new Proxy({},{get:(_,method)=>()=>{window.__deviceHardwareCalls.push(name+'.'+String(method));throw Error('Hardware access forbidden');}})});});};
const state=()=>page.evaluate(()=>JSON.parse(window.render_game_to_text()).application),ready=()=>page.waitForFunction(()=>JSON.parse(window.render_game_to_text?.()??'{}').application?.ready),frozen=()=>page.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(true));
const sourceSwitchesReady = () => page.waitForFunction(() => {
  const images = window.__GRAPHYSX__.query({ tag: "atmel-source-image" });
  return images.length === 16 && images.every(image => image.asset?.status === "ready");
});
async function clickSourceSwitch(index) {
  const point = await page.evaluate(index => {
    const { camera, renderer, world } = window.__GRAPHYSX_HOST__;
    camera.updateMatrixWorld(true);
    const control = world.getEntityObject("lab-atmel-switch-" + index);
    const position = control.getWorldPosition(control.position.clone()).project(camera);
    const rect = renderer.domElement.getBoundingClientRect();
    const x = rect.left + (position.x + 1) * rect.width / 2;
    const y = rect.top + (1 - position.y) * rect.height / 2;
    if (document.elementFromPoint(x, y) !== renderer.domElement) throw Error("The source switch is behind the panel");
    return { x, y };
  }, index);
  await page.mouse.click(point.x, point.y);
}
const shot=async name=>{await page.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(false));await drawStudio(page);await page.screenshot({path:path.join(output,name+'.png')});await frozen();};
const select=async id=>{await page.selectOption('[data-device-profile]',id);assert.equal((await state()).profile,id);assert.equal((await state()).armed,false);};
const tx=async()=> (await state()).log.find(e=>e.direction==='TX')?.hex;
const reach=async selectors=>{assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);for(const s of selectors){const e=page.locator(s);await e.scrollIntoViewIfNeeded();assert.ok(await e.evaluate(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),s+' must be reachable at44px');}};
const framed=async()=>{const p=await page.evaluate(()=>{const h=window.__GRAPHYSX_HOST__,v=h.camera.position.clone(),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(const e of window.__GRAPHYSX__.query({tag:'device-bench'})){const o=h.world.getEntityObject(e.id);o?.updateWorldMatrix(true,true);o?.traverseVisible(m=>{const a=m.geometry?.attributes.position;if(!a)return;for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld).project(h.camera);for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],v.getComponent(axis));max[axis]=Math.max(max[axis],v.getComponent(axis));}}});}return {min,max,hit:document.elementFromPoint((min[0]+max[0]+2)/4*innerWidth,(2-min[1]-max[1])/4*innerHeight)?.tagName};});assert.ok(p.min.every(v=>v>-1)&&p.max.every(v=>v<1),'All bench vertices must remain inside the frustum: '+JSON.stringify(p));assert.equal(p.hit,'CANVAS','Bench centre must remain clear of controls');return p;};
try{
 context = await launchPersistentSmokeContext(profile, { viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
 await attach();
 for (const [id, label] of [
   ['atmel-cubx', /Ouvrir les huit commandes 3D/],
   ['atmel-rtc', /Essayer le firmware de l’horloge/],
 ]) {
   await page.goto(new URL('?app=cubx&view=atmel&intro=0', base).href);
   await page.waitForFunction(() => {
     const app = JSON.parse(window.render_game_to_text?.() ?? '{}').application;
     return app?.application === 'cubx-atmel' && app.ready;
   });
   await page.locator('[data-atmel-view="panel"]').click();
   await page.getByRole('link', { name: label }).click();
   await page.waitForURL(url => url.searchParams.get('app') === 'device-lab');
   await ready();
   assert.equal(new URL(page.url()).searchParams.get('profile'), id);
   assert.equal((await state()).profile, id);
   assert.equal(await page.locator('[data-device-profile]').inputValue(), id);
   receipts.push({ fromCubxPanel: true, profile: id });
 }
 await page.goto(new URL('?intro=0',base).href);await page.click('.gx-go-archive');await page.click('[data-scene-id="archive-device-lab"]');await ready();await frozen();await reach(['[data-device-home]','[data-device-studio]','[data-device-profile]','[data-device-command="8"]']);await framed();await shot('device-overview');
 const previous=page.locator('[data-device-provenance-previous]');await previous.locator('..').locator('..').locator('summary').click();await previous.scrollIntoViewIfNeeded();const previousUrl=new URL(await previous.getAttribute('href'),page.url());assert.equal(previousUrl.pathname,'/assets/ports/device-lab.json');assert.ok(await previous.isVisible());const provenance=await page.request.get(previousUrl.href);assert.equal(provenance.status(),200);const originalHash=createHash('sha256').update((await provenance.text()).replace(/\r\n/g,'\n')).digest('hex');assert.equal(originalHash,'152e6eaef174ad2cfe2720d60c41256f4c33f80c8929acc44905a34ed0f0ee12');await shot('device-provenance');await previous.locator('..').locator('..').locator('summary').click();receipts.push({previousProvenance:true,originalHash});
 for(const [id,ending,reply]of [['physx-robot','','HELLO FROM ARDUINO-Ok'],['ballz18-comok','','-COMOK--'],['scene3d',' 04','HELLO FROM ARDUINO']]){await select(id);await page.click('[data-device-command="8"]');assert.equal((await state()).robotCommand,2);assert.equal((await state()).log[0].direction,'BLOCKED');await page.click('[data-device-identify]');assert.equal(await tx(),'10 80 00 00'+ending);assert.equal((await state()).log[0].text,reply);await page.click('[data-device-arm]');for(const command of [8,4,6,2]){await page.click(`[data-device-command="${command}"]`);assert.equal((await state()).robotCommand,command);assert.equal(await tx(),'10 '+command.toString(16).padStart(2,'0')+' 00 00'+ending);}await page.click('[data-device-pin]');await page.click('[data-device-sonar]');assert.equal(await tx(),'10 81 00 00'+ending);await page.click('[data-device-sweep]');assert.equal((await state()).radar.length,182);assert.equal(await tx(),'10 82 00 00'+ending);receipts.push({id,frames:true,arm:true,sonarPoints:182});}await shot('device-sonar');
 await select('physx-robot');
 const angle = page.locator('[data-sonar-angle]');
 assert.ok(await angle.isDisabled());
 await page.click('[data-device-arm]');
 await page.click('[data-device-pin]');
 assert.equal(await tx(), '10 7F 13 FF');
 await angle.press('ArrowRight');
 assert.equal(await tx(), '10 7F 0B 5B');
 const sonarPose = async () => (await sceneDocument(page)).entities.find(e => e.id === 'lab-sonar').transform.rotationDegrees;
 assert.deepEqual(await sonarPose(), [0, 1, 0]);
 await angle.press('Home');
 assert.deepEqual(await sonarPose(), [0, -90, 0]);
 await shot('physx-robot-sonar');
 await page.click('[data-device-sweep]');
 assert.deepEqual(await sonarPose(), [0, 0, 0]);
 await select('atmel-cubx');
 assert.equal(await angle.isVisible(), false);
 await sourceSwitchesReady();
 assert.equal(await page.locator('[data-device-identify]').isDisabled(), true);
 const source = await sceneDocument(page);
 assert.equal(source.entities.find(entity => entity.id === 'lab-bench-body').visible, false);
 const switches = source.entities.filter(entity => entity.tags?.includes("atmel-source-switch"));
 assert.equal(switches.length, 8);
 for (let i = 0; i < 8; i++) {
   const entity = switches.find(entity => entity.id === `lab-atmel-switch-${i}`);
   assert.deepEqual(entity.transform.position, [(-500 + i * 150) / 100, 0, 0]);
   assert.equal(entity.parentId, "lab-atmel-io-strip");
   await clickSourceSwitch(i);
   assert.equal(await tx(), "44 " + String(i).padStart(2, "0"));
   assert.equal(await page.locator(`[data-device-io="${i}"]`).getAttribute("aria-pressed"), "true");
   assert.equal((await sceneDocument(page)).entities.find(entity => entity.id === `lab-atmel-io-${i}-open`).visible, true);
 }
 await page.locator('[data-device-atmel]').scrollIntoViewIfNeeded();
 await shot('device-atmel-native-open');
 for (let i = 0; i < 8; i++) {
   await page.click(`[data-device-io="${i}"]`);
   assert.equal(await tx(), "45 " + String(i).padStart(2, "0"));
   assert.equal((await sceneDocument(page)).entities.find(entity => entity.id === `lab-atmel-io-${i}-closed`).visible, true);
 }
 await shot('device-atmel-native-closed');
 await page.fill('[data-device-clock]','08:07');
 await page.click('[data-device-time]');
 assert.equal(await tx(),'53 30 38 30 37');
 for(let i=0;i<4;i++){await page.fill(`[data-device-start="${i}"]`,'09:15');await page.fill(`[data-device-stop="${i}"]`,'10:30');await page.click(`[data-device-schedule="${i}"]`);assert.deepEqual((await state()).schedules[i],{label:['Light On','Light Off','Fan On','Fan Off'][i],start:'0915',stop:'1030',enabled:true});assert.equal(await tx(),Buffer.from('C'+(i*2)+'091510301').toString('hex').toUpperCase().match(/../g).join(' '));}
 receipts.push({id:'atmel-cubx',io:8,nativeRaycast:true,schedules:4,clock:true});
 await select('atmel-rtc');
 assert.equal((await state()).rtc.portP1,1);
 await page.click('[data-device-identify]');
 assert.equal(await tx(),'50');
 assert.equal((await state()).log[0].hex,'54');
 await page.selectOption('[data-rtc-slot]','7');
 await page.fill('[data-rtc-start]','18:01');
 await page.fill('[data-rtc-stop]','18:02');
 await page.check('[data-rtc-enabled]');
 await page.click('[data-rtc-program]');
 assert.equal(await tx(),'43 37 31 38 30 31 31 38 30 32 31');
 await page.click('[data-rtc-step="1"]');
 assert.equal((await state()).rtc.clock,'1801');
 assert.equal((await state()).io[7],true);
 await page.click('[data-rtc-step="1"]');
 assert.equal((await state()).rtc.clock,'1802');
 assert.equal((await state()).io[7],false);
 await page.locator('[data-rtc-io="on"]').locator('..').locator('..').locator('summary').click();
 await page.click('[data-rtc-io="on"]');
 assert.equal(await tx(),'44 07');
 assert.equal((await state()).io[7],false);
 assert.equal((await state()).log[0].direction,'TX');
 await page.locator('[data-rtc-display]').scrollIntoViewIfNeeded();
 await shot('device-atmel-rtc');
 receipts.push({id:'atmel-rtc',ping:true,firmwareAlarmSlots:8,clockEdges:true,rawOutputStub:true});
 await select('mearm');await page.click('[data-device-identify]');assert.equal(await tx(),'48');await page.click('[data-device-led]');assert.equal((await state()).log[0].direction,'BLOCKED');await page.click('[data-device-arm]');await page.click('[data-device-led]');assert.equal((await state()).meArm.started,true);assert.equal((await state()).log[0].text,'LED high');for(const [id,value]of [['middle',115],['left',30],['right',150],['claw',70]]){await page.locator(`[data-device-servo="${id}"]`).evaluate((e,value)=>{e.value=String(value);e.dispatchEvent(new Event("input",{bubbles:true}));},value);assert.equal((await state()).meArm[id],value);const pose=await page.evaluate(id=>window.__GRAPHYSX__.exportDocument().entities.find(e=>e.id==='lab-servo-'+id).transform.rotationDegrees,id);assert.equal(pose[1],value);}await shot('device-mearm');receipts.push({id:'mearm',servos:4,led:true});
 // Observe actual shared frames: advanceTime must not conceal a stale monitor.
 await page.locator('.gx-device-monitor').scrollIntoViewIfNeeded();await page.locator('.gx-device-monitor').focus();await page.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(false));await page.keyboard.down('ArrowRight');await page.keyboard.down('Control');await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.input.horizontal===1&&JSON.parse(window.render_game_to_text()).application.input.fire[0]);await page.keyboard.up('ArrowRight');await page.keyboard.up('Control');await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.input.horizontal===0&&!JSON.parse(window.render_game_to_text()).application.input.fire[0]);
 await page.mouse.move(...await page.locator('.gx-device-monitor').evaluate(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];}));await page.mouse.down({button:'right'});await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.input.fire[2]);await page.mouse.up({button:'right'});await page.waitForFunction(()=>!JSON.parse(window.render_game_to_text()).application.input.fire[2]);
 await page.evaluate(()=>{window.__labPad={connected:true,id:'Synthetic acceptance pad',axes:[.189,-.65],buttons:[{pressed:false},{pressed:true},{pressed:false},{pressed:true}]};Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[null,window.__labPad]});});await page.waitForFunction(()=>{const i=JSON.parse(window.render_game_to_text()).application.input;return i.horizontal===0&&i.vertical===.65&&i.fire[1]&&i.jump;});await shot('device-input-pad');await page.evaluate(()=>{window.__labPad.connected=false;});await page.evaluate(()=>window.__GRAPHYSX_HOST__.setFramesSuspended(false));await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.input.gamepad===null);await page.keyboard.down('ArrowLeft');await page.waitForFunction(()=>JSON.parse(window.render_game_to_text()).application.input.horizontal===-1);await page.evaluate(()=>window.dispatchEvent(new Event('blur')));assert.equal((await state()).input.horizontal,0);assert.equal((await state()).armed,false);await page.keyboard.up('ArrowLeft');await frozen();receipts.push({monitor:'shared-frame',syntheticPad:true,keyboardRelease:true,mouseRelease:true,blurStop:true});
 await select('atmel-cubx');
 await sourceSwitchesReady();
 await clickSourceSwitch(3);
 await page.evaluate(()=>{const a=window.__GRAPHYSX__,r=a.transaction([{op:'spawn',entity:{id:'keep-authored',type:'box',transform:{position:[2,2,1]},material:{color:'#f9819d'}}},{op:'update',id:'lab-servo-arm-left',patch:{material:{color:'#f9819d'},transform:{scale:[1.5,1,1]}}}]);if(!r.ok)throw Error(r.error);});const expected=await sceneDocument(page);assert.equal(expected.entities.find(entity=>entity.id==='lab-atmel-io-3-open').visible,true);assert.deepEqual(await page.evaluate(()=>window.__deviceHardwareCalls),[]);await page.click('[data-device-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();assert.equal(await page.locator('.gx-device-lab').count(),0);assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(expected));const name='Recovered device bench';await namedSave(page,name);assert.deepEqual(canonicalScene(JSON.parse(await readStoredScene(page,name))),canonicalScene(expected));const savedUrl=page.url();await context.close();context=await launchPersistentSmokeContext(profile,{viewport:{width:1440,height:960},reducedMotion:'reduce'});await attach();await page.goto(savedUrl);
 await page.locator('.gx-studio-simple:not([hidden])').waitFor();
 // The editor shell can mount while the initial world is still being replaced.
 await page.waitForFunction(title => JSON.parse(window.render_game_to_text?.() || '{}').studio?.savedName === title, name);
 await frozen();
 assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(expected));await sourceSwitchesReady();await shot('device-studio-cold');receipts.push({exactEditedSnapshot:true,sourceSwitchState:true,processRestart:true});
 for(const viewport of [{width:390,height:844},{width:320,height:720},{width:844,height:390},{width:1280,height:720}]){await page.setViewportSize(viewport);await page.goto(new URL('?app=device-lab&intro=0',base).href);await ready();await frozen();await reach(['[data-device-home]','[data-device-studio]','[data-device-profile]','[data-device-arm]','[data-device-sweep]']);await page.click('[data-device-frame]');await framed();await shot('device-'+viewport.width);await select('atmel-cubx');await reach(['[data-device-io="7"]','[data-device-schedule="3"]']);await select('mearm');await reach(['[data-device-servo="claw"]','[data-device-led]']);await shot('device-mearm-'+viewport.width);receipts.push({viewport,controlsReachable:true});}
 // Delayed source and same-ID replacement must never overwrite an authored/Studio document.
 for(const name of ['foreign-same-id','edited-before-source','studio-before-source','foreign-after-ready']){await page.setViewportSize({width:1280,height:900});await page.addInitScript(()=>{if(window.__deviceHoldInstalled)return;window.__deviceHoldInstalled=true;const actual=fetch.bind(window);window.fetch=async(...args)=>{const r=await actual(...args);if(String(args[0]).includes('/assets/ports/device-lab-v2.json')){window.__deviceSourceHeld=true;await new Promise(resolve=>{window.__releaseDeviceSource=resolve;});}return r;};});await page.goto(new URL('?app=device-lab&intro=0',base).href);await page.waitForFunction(()=>window.__deviceSourceHeld);if(name==='foreign-after-ready'){await page.evaluate(()=>window.__releaseDeviceSource());await ready();}if(name==='foreign-same-id'||name==='foreign-after-ready')await page.evaluate(()=>{const r=window.__GRAPHYSX__.create({schema:'graphysx.agent-world/v2',id:'archive-device-lab',label:'Keep foreign',entities:[{id:'keep-foreign',type:'box'}]});if(!r.ok)throw Error(r.error);});if(name==='edited-before-source')await page.evaluate(()=>{const r=window.__GRAPHYSX__.spawn({id:'keep-edit',type:'box'});if(!r.ok)throw Error(r.error);});const keep=await sceneDocument(page);if(name==='studio-before-source'){await page.click('[data-device-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();}if(name!=='foreign-after-ready')await page.evaluate(()=>window.__releaseDeviceSource());await page.waitForTimeout(200);assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(keep));if(name!=='studio-before-source'){assert.equal((await state()).phase,'foreign');await page.click('[data-device-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();}assert.deepEqual(canonicalScene(await sceneDocument(page)),canonicalScene(keep));assert.deepEqual(await page.evaluate(()=>window.__deviceHardwareCalls),[]);receipts.push({name,preserved:true});}
 assert.deepEqual(errors,[]);await fs.writeFile(path.join(output,'device-lab.json'),JSON.stringify({passed:true,errors,receipts},null,2));console.log('PASS device protocols and original Atmel RTC simulator, live input, edited persistent Studio snapshot, responsive controls and four ownership fences');
}catch(error){if(page&&!page.isClosed()){await page.screenshot({path:path.join(output,'failure.png')}).catch(()=>{});await fs.writeFile(path.join(output,'failure-state.json'),JSON.stringify(await state().catch(()=>null),null,2));}throw error;}finally{await context?.close();}
