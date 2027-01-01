import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchSmokeBrowser,applySmokeTimeout} from './smoke-harness.mjs';
import {namedSave,readStoredScene,sceneDocument,canonicalScene,drawStudio} from './studio-smoke-helpers.mjs';
import {importBrowserModule} from '../test/support/import-browser-module.mjs';
const {readXmlSourceRecord}=await importBrowserModule(new URL('../src/archive-xml-worlds-scene.ts',import.meta.url));
const base=process.env.SMOKE_BASE??'http://127.0.0.1:4210/',output=path.resolve(process.env.SMOKE_ARTIFACTS??'output/playwright/xml-worlds');await fs.mkdir(output,{recursive:true});
const browser=await launchSmokeBrowser(),errors=[],receipts=[];let active;
const ready=p=>p.waitForFunction(()=>{const s=JSON.parse(window.render_game_to_text?.()??'{}').application;return s?.id==='xml-worlds'&&s.ready&&s.framed;});
const state=p=>p.evaluate(()=>JSON.parse(window.render_game_to_text()).application);
const shot=async(p,name)=>{await drawStudio(p);await p.screenshot({path:path.join(output,name+'.png')});};
async function verifyPositions(page, source) {
 const name = 'testworld-positions.xml';
 const id = 'xml-testworld-object-6';
 const original = await sceneDocument(page);
 await page.locator('[data-studio-entity="'+id+'"]').click();
 assert.equal(await page.locator('[data-studio-entity="'+id+'"]').textContent(),'Bushx1 · copie 1');
 await page.getByLabel('Position Z',{exact:true}).waitFor();
 const move = [4.25, 1.5, -7];
 await page.evaluate(({id, move}) => {
  const result = window.__GRAPHYSX__.update(id, {transform: {position: move}});
  if (!result.ok) throw Error(result.error);
 }, {id, move});
 const edited = await sceneDocument(page);
 const menu = page.locator('.gx-studio-file summary');
 await menu.click();
 await shot(page,'xml-studio-file');
 const pending = page.waitForEvent('download');
 await page.click('[data-studio-action="xml-positions-export"]');
 const download = await pending;
 assert.equal(download.suggestedFilename(),name);
 const pathToXml = path.join(output,name);
 await download.saveAs(pathToXml);
 const xml = await fs.readFile(pathToXml,'utf8');
 assert.equal((xml.match(/<Name>Bushx1<\/Name>/g) ?? []).length,3);
 assert.match(xml,/<x>4\.25<\/x>\s*<y>1\.5<\/y>\s*<z>7<\/z>/);
 await page.click('[data-studio-action="undo"]');
 await same(await sceneDocument(page),original,'Undo the move before reapplying the saved positions');
 const read = async contents => {
  await menu.click();
  const chooser = page.waitForEvent('filechooser');
  await page.click('[data-studio-action="xml-positions-import"]');
  await (await chooser).setFiles({name,mimeType:'application/xml',buffer:Buffer.from(contents)});
 };
 await read(Buffer.from(source.documents.find(d=>d.id==='myworld').sourceXmlBase64,'base64'));
 await page.locator('.gx-studio-status').filter({hasText:/Choisis le XML de TestWorld/}).waitFor();
 await same(await sceneDocument(page),original,'An unrelated XML cannot replace the scene');
 await read(xml);
 await page.locator('.gx-studio-status').filter({hasText:/Positions appliquées/}).waitFor();
 await same(await sceneDocument(page),edited,'The identified copy moves without changing unrelated records or edits');
 await page.click('[data-studio-action="undo"]');
 await same(await sceneDocument(page),original,'The complete XML transfer is undoable');
 await page.click('[data-studio-action="redo"]');
 await same(await sceneDocument(page),edited,'Redo restores the edited placement');
 await shot(page,'xml-positions-applied');
}
const open=async(viewport={width:1440,height:960})=>{const context=await browser.newContext({viewport,reducedMotion:'reduce'}),page=applySmokeTimeout(await context.newPage());active=page;page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});page.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.failure()?.errorText+' '+r.url());});return {page,context};};
const same=async(actual,expected,label)=>{if(!isDeepStrictEqual(canonicalScene(actual),canonicalScene(expected))){await fs.writeFile(path.join(output,'actual.json'),JSON.stringify(actual));await fs.writeFile(path.join(output,'expected.json'),JSON.stringify(expected));throw Error(label+'; exact documents recorded');}};
const metadata=(definition,source)=>{
 for(const doc of source.documents)for(const {record,duplicateTargetIndex} of doc.objects){
  const entity=definition.entities.find(e=>e.id===`xml-${doc.id}-object-${record.index}`);
  assert.deepEqual(readXmlSourceRecord(entity),record);
  if(duplicateTargetIndex!==undefined)assert.ok(entity.tags.includes(`xml-duplicate-of:xml-${doc.id}-object-${duplicateTargetIndex}`));
 }
};
const layout=async p=>{assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);for(const selector of ['[data-xml-home]','[data-xml-studio]','[data-xml-frame]']){const element=p.locator(selector);await element.scrollIntoViewIfNeeded();assert.ok(await element.evaluate(e=>{const r=e.getBoundingClientRect();return r.height>=44&&r.width>=44&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),selector+' reachable');}};
const projection=async p=>p.evaluate(()=>{
 const host=window.__GRAPHYSX_HOST__,entities=window.__GRAPHYSX__.query(),byId=new Map(entities.map(e=>[e.id,e])),points=[];
 for(const e of entities){if(!['model','mesh','box','sphere','cylinder','cone'].includes(e.type))continue;let a=e,visible=true;while(a){if(!a.visible){visible=false;break;}a=a.parentId?byId.get(a.parentId):null;}if(!visible)continue;
  const object=host.world.getEntityObject(e.id);object.updateWorldMatrix(true,true);object.traverseVisible(m=>{if(!m.isMesh)return;const v=m.geometry.attributes.position;for(let i=0;i<v.count;i++)points.push(host.camera.position.clone().fromBufferAttribute(v,i).applyMatrix4(m.matrixWorld).project(host.camera));});
 }
 const min=[Math.min(...points.map(p=>p.x)),Math.min(...points.map(p=>p.y))],max=[Math.max(...points.map(p=>p.x)),Math.max(...points.map(p=>p.y))],x=(min[0]+max[0])/2,y=(min[1]+max[1])/2;
 return {count:points.length,min,max,centerOnCanvas:document.elementFromPoint((x+1)*innerWidth/2,(1-y)*innerHeight/2)?.tagName==='CANVAS',spanPixels:[(max[0]-min[0])*innerWidth/2,(max[1]-min[1])*innerHeight/2]};
});
try{
 const {page,context}=await open();await page.goto(new URL('?intro=0',base).href);await page.locator('.gx-go-archive').click();await page.locator('[data-scene-id="archive-xml-worlds"]').click();await ready(page);await layout(page);
 assert.equal(new URL(page.url()).searchParams.get('app'),'xml-worlds');assert.equal(await page.locator('[data-xml-world] option').count(),3);
 const source=await page.evaluate(async()=>await(await fetch('/assets/ports/archive-xml-worlds-v2.json')).json()),bounds=[];
 const measure=async(docId,object)=>{
  const measured=await page.evaluate(id=>{const host=window.__GRAPHYSX_HOST__,object=host.world.getEntityObject(id),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];object.updateWorldMatrix(true,true);object.traverseVisible(m=>{if(!m.isMesh)return;const a=m.geometry.attributes.position;for(let i=0;i<a.count;i++){const point=host.camera.position.clone().fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld);for(let j=0;j<3;j++){min[j]=Math.min(min[j],point.getComponent(j));max[j]=Math.max(max[j],point.getComponent(j));}}});return {min,max};},`xml-${docId}-object-${object.record.index}`);
  const r=object.record,model=source.models.find(m=>m.id===(object.modelId??object.repairModelId));let local;
  if(model)local=model.nativeBounds;
  else {let half;if(r.action==='PHYSICCUBE')half=r.scale.map(n=>n/2);else if(r.action==='PHYSICSPHERE')half=[r.scale[0],r.scale[0],r.scale[0]];else half=[r.scale[1]/2,r.scale[0],r.scale[0]];local={min:half.map(n=>-n),max:half};}
  const expectedMin=[],expectedMax=[];for(let j=0;j<3;j++){const values=[local.min[j],local.max[j]].map(n=>(r.position[j]+n*(model?r.scale[j]:1))*(j===2?-1:1));expectedMin.push(Math.min(...values));expectedMax.push(Math.max(...values));}
  await fs.writeFile(path.join(output,'last-bounds.json'),JSON.stringify({docId,record:r,...measured,expectedMin,expectedMax},null,2));
  for(let j=0;j<3;j++){assert.ok(Math.abs(measured.min[j]-expectedMin[j])<2e-4,docId+'/'+r.index+' min '+j);assert.ok(Math.abs(measured.max[j]-expectedMax[j])<2e-4,docId+'/'+r.index+' max '+j);}
  bounds.push({docId,index:r.index,...measured,expectedMin,expectedMax});
 };
 for(const doc of source.documents){await page.selectOption('[data-xml-world]',doc.id);await page.click('[data-xml-source]');await page.click('[data-xml-frame]');const s=await state(page);assert.equal(s.selected,doc.id);assert.equal(s.records.length,doc.objects.length);assert.equal(s.view,'source');assert.equal(s.records.filter(o=>o.rendered).length,doc.objects.filter(o=>o.modelId||o.resolution==='source-primitive').length);
  for(const object of doc.objects)if(object.modelId||object.resolution==='source-primitive')await measure(doc.id,object);
  await shot(page,'xml-source-'+doc.id);const projected=await projection(page);assert.ok(projected.min.every(n=>n> -1)&&projected.max.every(n=>n<1)&&projected.centerOnCanvas,'Whole '+doc.id+' visible outside opaque controls');
 }
 assert.equal(bounds.length,13);console.log('PASS all 13 source visuals preserve native bounds and placements');
 await page.selectOption('[data-xml-world]','testworld');
 for(const index of [6,7]){
  await page.selectOption('[data-xml-object]',String(index));
  assert.match(await page.locator('[data-xml-status]').textContent(),/copie de Bushx1 · modèle recherché bush1\.X/);
  assert.equal(await page.locator('[data-xml-isolate]').isDisabled(),true);
 }
 await shot(page,'xml-source-bush-copies');receipts.push({testWorldDuplicateTargets:2});
 await page.click('[data-xml-dominus]');
 assert.equal((await state(page)).records.filter(record=>record.rendered).length,8);
 await page.selectOption('[data-xml-object]','7');
 assert.match(await page.locator('[data-xml-status]').textContent(),/buisson du Dominus à la pose XML/);
 await page.locator('[data-xml-isolate]').click();
 await shot(page,'xml-testworld-dominus-bush');
 assert.ok((await projection(page)).spanPixels.every(size=>size>40));
 await page.click('[data-xml-source]');
 assert.equal((await state(page)).records.filter(record=>record.rendered).length,5);
 await page.selectOption('[data-xml-world]','myworld-copy');await page.locator('[data-xml-evidence] summary').click();const event=page.waitForEvent('download');await page.locator('[data-xml-download]').click();const downloaded=await event,bytes=await fs.readFile(await downloaded.path());assert.equal(createHash('sha256').update(bytes).digest('hex'),source.documents.find(d=>d.id==='myworld-copy').sha256);await page.locator('[data-xml-evidence] summary').click();
 await page.selectOption('[data-xml-world]','myworld');await page.selectOption('[data-xml-object]','1');await page.locator('[data-xml-isolate]').click();await shot(page,'xml-tiny-native-cylinder');let p=await projection(page);assert.ok(p.spanPixels.every(n=>n>100),'The original 0.05-radius cylinder can actually be inspected');
 await page.evaluate(()=>{window.__GRAPHYSX__.undo();window.__GRAPHYSX__.undo();});await page.waitForFunction(()=>{const s=JSON.parse(window.render_game_to_text()).application;return s.focus===null&&!s.isolated&&Math.hypot(...s.camera.position.map((n,i)=>n-s.camera.target[i]))>300;});
 await page.evaluate(()=>{window.__GRAPHYSX__.redo();window.__GRAPHYSX__.redo();});await page.waitForFunction(()=>{const s=JSON.parse(window.render_game_to_text()).application;return s.focus===1&&s.isolated&&Math.hypot(...s.camera.position.map((n,i)=>n-s.camera.target[i]))<2;});
 await page.click('[data-xml-frame]');await page.click('[data-xml-repair]');assert.equal((await state(page)).records.filter(o=>o.rendered).length,4);for(const o of source.documents.find(d=>d.id==='myworld').objects.filter(o=>o.repairModelId))await measure('myworld',o);
 await page.selectOption('[data-xml-object]','3');await page.locator('[data-xml-isolate]').click();await shot(page,'xml-explicit-suzanne-path-repair');
 await page.evaluate(url=>{const api=window.__GRAPHYSX__,id='xml-myworld-copy-object-5',slot=api.query({ids:[id]})[0].materialSlots[1].id;let r=api.update(id,{label:'My authored airplane',modelMaterialOverrides:{[slot]:{color:'#e1b55d'}}});if(!r.ok)throw Error(r.error);r=api.spawn({id:'my-added-plane',type:'model',label:'My added native model',asset:{url,format:'graphysx-mesh-json'},transform:{position:[5,5,5]}});if(!r.ok)throw Error(r.error);},source.models.find(m=>m.id==='airplane-lp').url);
 await page.waitForFunction(()=>window.__GRAPHYSX__.query({ids:['my-added-plane']})[0]?.asset?.status==='ready');assert.ok((await state(page)).ready,'Adding a user model must not disable the source application');
 await page.selectOption('[data-xml-world]','testworld');await page.selectOption('[data-xml-world]','myworld-copy');assert.equal(await page.evaluate(()=>window.__GRAPHYSX__.query({ids:['xml-myworld-copy-object-5']})[0].label),'My authored airplane');
 await page.selectOption('[data-xml-world]','testworld');
 await page.click('[data-xml-dominus]');
 const expected=await sceneDocument(page);metadata(expected,source);await page.click('[data-xml-studio]');await page.locator('.gx-studio-simple:not([hidden])').waitFor();await same(await sceneDocument(page),expected,'Studio preserves every source record, repair, hidden composition and authored edit');await namedSave(page,'Mondes XML retrouvés');const raw=await readStoredScene(page,'Mondes XML retrouvés');await same(JSON.parse(raw),expected,'Named save preserves the whole document');await page.reload();
 await page.waitForFunction(target=>{const api=window.__GRAPHYSX__,m=api?.query({type:'model'})??[];return api?.state()?.world.id===target.id&&api.query().length===target.count&&m.length===target.models&&m.every(m=>m.asset?.status==='ready');},{id:expected.id,count:expected.entities.length,models:expected.entities.filter(entity=>entity.type==='model').length});
 const restored=await sceneDocument(page);await same(restored,expected,'Cold reopening preserves every source and authored field');metadata(restored,source);await shot(page,'xml-studio-cold-reopened');
 await verifyPositions(page,source);
 await same(JSON.parse(await readStoredScene(page,'Mondes XML retrouvés')),expected,'Position transfers do not overwrite a saved scene');
 receipts.push({sourceVisuals:13,optionalRepairs:2,dominusBushes:restored.entities.filter(entity=>entity.visible&&entity.tags?.includes('xml-dominus-bush-alternative')).length,bounds,sourceRecordCount:19,originalXmlDownload:true,viewUndoRedo:true,savedCharacters:raw.length,fullColdReopen:true,positionTransfer:true});await context.close();
 for(const [viewport,id]of [[{width:390,height:844},'testworld'],[{width:320,height:740},'myworld-copy'],[{width:844,height:390},'myworld']]){
  const {page,context}=await open(viewport);await page.goto(new URL('?app=xml-worlds&world='+id+'&intro=0',base).href);await ready(page);assert.equal((await state(page)).selected,id);assert.equal(await page.evaluate(()=>window.__GRAPHYSX__.state().paused),true);await layout(page);await page.click('[data-xml-frame]');await shot(page,'xml-'+id+'-'+viewport.width);const q=await projection(page);assert.ok(q.min.every(n=>n> -1)&&q.max.every(n=>n<1)&&q.centerOnCanvas,id+' visible in compact layout');receipts.push({viewport,id,unobscuredGeometry:true});await context.close();
 }
 assert.deepEqual(errors,[]);await fs.writeFile(path.join(output,'xml-worlds.json'),JSON.stringify({passed:true,errors,receipts},null,2));console.log('PASS XML worlds: source fidelity, explicit repairs, native units, metadata, edit-preserving views, Studio/save/reopen and compact layouts');
}catch(error){if(active&&!active.isClosed())await active.screenshot({path:path.join(output,'failure.png')}).catch(()=>{});await fs.writeFile(path.join(output,'xml-worlds-failure.json'),JSON.stringify({error:error.message,errors,receipts},null,2));throw error;}finally{await browser.close();}
