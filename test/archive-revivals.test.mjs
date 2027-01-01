import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {MeshStandardMaterial} from 'three';
import {decodeBinaryX,binaryXTokens} from '../scripts/directx-binary.mjs';
import {validatePlaygroundShader} from '../server/visual-effects.mjs';
import {validateStoredSceneDefinition,applyCommands} from '../server/scene-commands.mjs';
import {assertInlineMesh,assertMeshSceneBudget} from '../server/inline-mesh.mjs';
import {importBrowserModule} from './support/import-browser-module.mjs';
import {applyPlaygroundShader,updatePlaygroundShader} from '../src/playground-material.ts';
import {productAssetManifest} from '../scripts/product-assets.mjs';
const read=file=>readFileSync(new URL('../'+file,import.meta.url));
const json=file=>JSON.parse(read(file));
const source=json('public/assets/ports/archive-playground.json'),dominus=json('public/assets/ports/archive-dominus.json');
const {buildPlayground,playgroundTerrainCommands}=await importBrowserModule(new URL('../src/archive-playground-scene.ts',import.meta.url));
const {buildDominus,dominusViewCommands,libraryCounts,libraryEntries,libraryAvailability,libraryFile,objectLibraryDocument}=await importBrowserModule(new URL('../src/archive-dominus-scene.ts',import.meta.url));

test('complete Playground composition survives bounded v2 storage with original topology',()=>{
 const world=buildPlayground(source);validateStoredSceneDefinition(world);assertMeshSceneBudget(world.entities);
 const triangles=parent=>world.entities.filter(e=>e.parentId===parent).reduce((n,e)=>n+e.mesh.indices.length/3,0);
 assert.equal(triangles('playground-terrain'),200);
 for(let i=0;i<3;i++){assert.equal(triangles('playground-morph-'+i),720);assert.equal(triangles('playground-'+['earth','mars','moon'][i]),4900);}
 assert.equal(world.entities.find(e=>e.id==='playground-airplane').asset.fitSize,Math.max(...source.airplaneBounds.size));
 assert.equal(world.entities.find(e=>e.id==='playground-airplane').behaviors[0].speedDegrees,100);
 for(const e of world.entities.filter(e=>e.mesh))assertInlineMesh(e.mesh);
 assert.deepEqual(JSON.parse(JSON.stringify(world)),world);
});

test('all terrain slider extremes retain the document budget and preserve user objects',()=>{
 let world=buildPlayground(source);
 world.entities.push({id:'my-object',type:'box',parentId:'playground-terrain',label:'Keep this'});
 world.entities.find(e=>e.id==='playground-terrain-mesh-0').material.color='#123456';
 for(const [width,height] of [[100,100],[1,100],[100,1],[10,10]]){
  ({definition:world}=applyCommands(world,playgroundTerrainCommands(world,width,height)));
  validateStoredSceneDefinition(world);assertMeshSceneBudget(world.entities);
  assert.equal(world.entities.find(e=>e.id==='my-object').label,'Keep this');
  assert.equal(world.entities.find(e=>e.id==='playground-terrain-mesh-0').material.color,'#123456');
  const active=world.entities.filter(e=>e.parentId==='playground-terrain'&&e.mesh&&e.visible!==false);
  assert.equal(active.reduce((n,e)=>n+e.mesh.indices.length/3,0),2*width*height);
 }
});

test('ObjectLibrary shares port edits and preserves all rows through Studio commands and JSON',async()=>{
 const {readXmlSourceRecord,exportXmlPositions,importXmlPositions}=await importBrowserModule(new URL('../src/archive-xml-worlds-scene.ts',import.meta.url));
 const rows=JSON.parse(read('src/content/object-library-catalog.json')).objects;
 const scene=JSON.parse(JSON.stringify(buildDominus(dominus,'library')));
 validateStoredSceneDefinition(scene);
 const get=id=>scene.entities.find(e=>e.id===id);
 let visible=0;
 for(const row of rows){
  const id='dominus-source-'+row.name.toLowerCase(),group=get(id);
  const record=readXmlSourceRecord(group);
  for(const [key,value] of Object.entries(record))assert.deepEqual(value,row[key]);
  assert.deepEqual(group.transform.position,[row.position[0],row.position[1],-row.position[2] || 0]);
  const model=get(id+'-model');
  if(model&&model.visible!==false)visible++;else assert.ok(group.tags.includes('library:missing'));
 }
 assert.equal(visible,49);
 const missing=libraryEntries.filter(row=>libraryAvailability(row,"library")==="missing");
 assert.equal(missing.length,12);
 assert.equal(new Set(missing.map(libraryFile)).size,10);
 for(const entry of missing.filter(row=>row.record.action==="DUPLICATE")){
  const pivot=get("dominus-source-"+entry.record.name.toLowerCase());
  assert.ok(pivot.tags.includes("xml-duplicate-of:dominus-source-bushx1"));
  assert.deepEqual(pivot.transform.scale,get("dominus-source-bushx1").transform.scale);
  assert.equal(libraryFile(entry).split("\\").at(-1),"bush1.X");
 }
 assert.equal(get("dominus-source-bushx1-model").asset.alphaTest,128/255);
 assert.equal(get("dominus-source-tree_green02-model").asset.alphaTest,128/255);
 assert.equal(get("dominus-gallery-bush_01-model").asset.alphaTest,.04);
 const xml=exportXmlPositions(objectLibraryDocument,scene);
 assert.equal(createHash("sha256").update(xml).digest("hex").toUpperCase(),json('src/content/object-library-catalog.json').sourceDocument.sha256);
 const edits=structuredClone(scene);
 const modified=edits.entities.filter(e=>["dominus-source-archechinois","dominus-source-spacecontroltower","dominus-source-port_crateshed"].includes(e.id));
 for(const [index,pivot] of modified.entries()) pivot.transform.position=[index,2,-3];
 const updated=exportXmlPositions(objectLibraryDocument,edits);
 const moves=importXmlPositions(objectLibraryDocument,scene,updated);
 assert.equal(moves.length,3);
 assert.equal(exportXmlPositions(objectLibraryDocument,applyCommands(scene,moves).definition),updated);
 assert.deepEqual(libraryCounts('library'),{source:49,variants:0,missing:12});
 assert.deepEqual(libraryCounts('variants'),{source:49,variants:10,missing:2});
 const lamp=get('dominus-source-lamp-model');
 assert.ok(lamp.tags.includes('library-recovered'));
 assert.equal(lamp.asset.id,'archive-object-library-lamp-v1');
 assert.deepEqual(Object.values(lamp.modelMaterialOverrides).map(m=>Math.round(m.opacity*100)),[33,8]);
 const extended=applyCommands(scene,dominusViewCommands('variants')).definition;
 validateStoredSceneDefinition(extended);
 assert.equal(extended.entities.filter(e=>e.tags?.includes('library-variant')&&e.visible).length,10);
 assert.equal(get('dominus-source-mainboard-model').visible,false);
 assert.ok(extended.entities.find(e=>e.id==='dominus-source-mainboard-model').visible);
 const valve=extended.entities.find(e=>e.id==='dominus-source-valve_handle-model');
 assert.equal(valve.asset.format,'gltf');
 assert.ok(valve.tags.includes('license:CC-BY-NC-ND-3.0'));
 const strict=applyCommands(extended,dominusViewCommands('library')).definition;
 assert.deepEqual(JSON.parse(JSON.stringify(strict.entities)),scene.entities);
 assert.equal(get('dominus-source-ballfloor-model').material.texture.id,'checker');
 assert.equal(get('dominus-source-prisme-model').mesh.indices.length,169*3);
 assert.equal(get('dominus-source-floor').visible,false);
 const port=applyCommands(scene,dominusViewCommands('source')).definition;
 assert.equal(port.entities.find(e=>e.id==='dominus-library').visible,false);
});

test('all 65 Dominus models and all 28 source pivots remain ordinary editable model entities',()=>{
 const world=buildDominus(dominus);validateStoredSceneDefinition(world);
 assert.equal(world.entities.filter(e=>e.type==='model').length,118);
 for(const p of dominus.portPlacements){
  const key=p.name.toLowerCase(),group=world.entities.find(e=>e.id==='dominus-source-'+key),mesh=world.entities.find(e=>e.parentId===group.id&&e.type==='model'),record=dominus.models.find(m=>m.id===key);
  assert.deepEqual(group.transform.position,[p.position[0],p.position[1],-p.position[2]]);assert.deepEqual(group.transform.scale,p.scale);
  const center=record.bounds.min.map((n,i)=>(n+record.bounds.max[i])/2);
  assert.deepEqual(mesh.transform.position,[center[0],center[1],-center[2]]);assert.equal(mesh.asset.fitSize,Math.max(...record.bounds.size));
 }
 const edited=world.entities.find(e=>e.id==='dominus-source-port_crateshed-model');edited.label='My recovered shed';
 const switched=applyCommands(world,dominusViewCommands('models')).definition;
 assert.equal(switched.entities.find(e=>e.id===edited.id).label,edited.label);
 assert.equal(switched.entities.find(e=>e.id==='dominus-source').visible,false);
 assert.equal(switched.entities.find(e=>e.id==='dominus-models').visible,true);
 assert.equal(dominus.models.filter(m=>m.recovery==='decoded-binary-x').length,2);
});

test('ObjectLibrary supplemental media bind the native Lamp and identify alternate archive exports',async()=>{
 const recovery=json('src/content/object-library-recovered.json');
 const manifest=new Set((await productAssetManifest()).files);
 for(const key of ['Lamp','MainBoard','Fontaine']){
  const record=recovery.entries[key],model=json('public'+record.url);
  assert.ok(manifest.has(record.url));
  assert.equal(model.meshes.reduce((n,m)=>n+m.indices.length/3,0),record.triangles);
  assert.equal(model.meshes.reduce((n,m)=>n+m.positions.length/3,0),record.vertices);
  if(key==='Lamp')assert.equal(model.provenance.sourceSha256,recovery.references[0].sha256);
 }
 for(const t of recovery.textures){
  assert.ok(manifest.has(t.url));
  assert.equal(createHash('sha256').update(read('public'+t.url)).digest('hex'),t.sha256);
 }
 const board=json('public'+recovery.entries.MainBoard.url);
 assert.deepEqual(new Set(board.meshes.flatMap(m=>m.materials.map(s=>s.textureUrl).filter(Boolean))),new Set(recovery.textures.map(t=>t.url)));
 const mesh=board.meshes[0],bindings=board.provenance.faceBindings[0].groups;
 assert.equal(bindings.length,8);
 assert.ok(bindings.every(binding=>!binding.consecutive));
 for(const [index,group] of mesh.groups.entries()){
  const binding=bindings[index];
  assert.equal(mesh.materials[group.materialIndex].name,binding.name);
  assert.equal(group.count/3,binding.faces);
  assert.equal(createHash('sha256').update(JSON.stringify(mesh.indices.slice(group.start,group.start+group.count))).digest('hex'),binding.triangleIndexSha256);
 }
 const pcbGroup=mesh.groups[0],pcbUvs=mesh.indices.slice(pcbGroup.start,pcbGroup.start+pcbGroup.count).flatMap(i=>mesh.uvs.slice(i*2,i*2+2));
 assert.equal(bindings[0].triangleIndexSha256,'844add3c16ca7508910c017da947bee8e5f019c70dd1f46dbc4f39287aff3d72');
 assert.ok(pcbUvs.every(uv=>uv>=0&&uv<=1),'The mainboard texture faces must use their authored UV island');
 const valve=recovery.entries.valve_handle,glb=read('public'+valve.url);
 assert.ok(manifest.has(valve.url));
 assert.equal(glb.readUInt32LE(0),0x46546c67);
 assert.equal(glb.readUInt32LE(8),glb.length);
 const jsonBytes=glb.readUInt32LE(12),gltf=JSON.parse(glb.subarray(20,20+jsonBytes).toString('utf8')),binStart=28+jsonBytes;
 assert.equal(gltf.accessors[gltf.meshes[0].primitives[0].attributes.POSITION].count,valve.triangles*3);
 assert.equal(valve.sourceVertices,276);
 assert.equal(valve.triangles,572);
 assert.equal(gltf.asset.extras.license.id,'CC-BY-NC-ND-3.0');
 assert.equal(gltf.asset.extras.sourceSha256,valve.sourceSha256);
 assert.equal(gltf.materials[0].normalTexture.index,1);
 assert.equal(gltf.materials[0].extensions.KHR_materials_specular.specularColorTexture.index,2);
 assert.equal(gltf.images.length,3);
 for(const [i,map] of valve.maps.entries()){
  const view=gltf.bufferViews[gltf.images[i].bufferView];
  const png=glb.subarray(binStart+view.byteOffset,binStart+view.byteOffset+view.byteLength);
  assert.equal(createHash('sha256').update(png).digest('hex'),map.pngSha256);
 }
});

test('formerly unsupported binary source files decode every mesh, UV and material binding',()=>{
 for(const [name,vertices,triangles,groups] of [['port_crateshed',274,176,4],['renzokscale',917,1118,1]]){
  const bytes=read('test/fixtures/dominus/'+name+'.x'),record=dominus.models.find(m=>m.id===name);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),record.sourceSha256);
  const result=decodeBinaryX(bytes,{textureUrl:name=>dominus.textures.find(t=>t.source.split('/').at(-1).toLowerCase()===name.toLowerCase()).url});
  assert.equal(result.vertexCount,vertices);assert.equal(result.triangleCount,triangles);assert.equal(result.materialGroupCount,groups);
  assert.deepEqual(result.bounds,record.bounds);
  const published=json('public'+record.url);assert.deepEqual(result.meshes,published.meshes);
  for(const mesh of result.meshes){assert.equal(mesh.uvs.length,mesh.vertexCount*2);assert.equal(mesh.groups.reduce((n,g)=>n+g.count,0),mesh.indices.length);assert.ok(mesh.materials.every(m=>m.textureUrl.startsWith('/assets/')));}
 }
});

test('binary decoder rejects truncation, unsupported encodings and oversized records before allocation',()=>{
 const bytes=read('test/fixtures/dominus/port_crateshed.x');
 for(const length of [0,15,17,22,bytes.length-1])assert.throws(()=>decodeBinaryX(bytes.subarray(0,length)));
 const count=Buffer.from(bytes);count.writeUInt32LE(0xffffffff,18);assert.throws(()=>binaryXTokens(count),/long|Truncated/);
 const header=Buffer.from(bytes);header.write('bzip',8,'ascii');assert.throws(()=>decodeBinaryX(header),/header/);
 const token=Buffer.from(bytes);token.writeUInt16LE(0xffff,16);assert.throws(()=>decodeBinaryX(token),/token/);
});

test('Playground effects are fixed, shared-clock programs and cannot carry arbitrary shader source',()=>{
 for(const effect of ['morph','unlit']){
  const settings={id:'archive-playground',effect};validatePlaygroundShader(settings);
  const world=buildPlayground(source);world.entities.find(e=>e.id==='playground-cube').material.shader=settings;validateStoredSceneDefinition(world);
 }
 for(const bad of [{id:'archive-playground',effect:'eval'},{id:'archive-playground',effect:'morph',vertexShader:'void main(){}'},{id:'archive-playground'},{id:'other',effect:'morph'}])assert.throws(()=>validatePlaygroundShader(bad));
 const material=new MeshStandardMaterial();applyPlaygroundShader(material,{id:'archive-playground',effect:'morph'});
 const uniforms=material.userData.graphysxPlaygroundUniforms;updatePlaygroundShader(material,2);assert.equal(uniforms.gxPlaygroundFrame.value,121);
 applyPlaygroundShader(material,{id:'archive-playground',effect:'morph'});assert.equal(material.userData.graphysxPlaygroundUniforms,uniforms);
 applyPlaygroundShader(material,{id:'archive-playground',effect:'unlit'});assert.equal(material.userData.graphysxPlaygroundUniforms,uniforms);
 applyPlaygroundShader(material,null);assert.equal(material.userData.graphysxPlaygroundUniforms,undefined);material.dispose();
});

test('the production manifest includes exact Playground GLB/sky assets and both recovered binary models',async()=>{
 const manifest=await productAssetManifest(),urls=new Set(manifest.files);
 for(const item of source.assets){assert.ok(urls.has(item.url),item.url);assert.equal(createHash('sha256').update(read('public'+item.url)).digest('hex'),item.sha256);}
 for(const item of dominus.models.filter(m=>m.recovery==='decoded-binary-x'))assert.ok(urls.has(item.url),item.url);
 assert.ok(urls.has('/assets/ports/dominus/renzokdo.jpg'));
});

test('the revival ledger accounts for every legacy harness and links recoveries to usable evidence',()=>{
 const ledger=json('docs/revival-status.json');
 const entries=[...read('src/preview-registry.ts').toString().matchAll(/id:\s*"([^"]+)"([\s\S]*?)(?=\bid:\s*"|$)/g)];
 const unresolved=entries.filter(([, , entry])=>/state:\s*"unconverted"/.test(entry)).map(([,id])=>id).sort();
 const reconciled=ledger.previewReconciliation.map(entry=>entry.id).sort();
 assert.deepEqual(reconciled,unresolved,'New or removed legacy harnesses require an explicit reconciliation');
 assert.equal(new Set(reconciled).size,reconciled.length);
 const experiences=new Map(ledger.experiences.map(entry=>[entry.id,entry]));
 for(const entry of [...ledger.experiences,...ledger.previewReconciliation,...ledger.researchQueue]){
  if(entry.experience)assert.ok(experiences.has(entry.experience),entry.id+' must name a tracked experience');
  for(const file of [entry.evidence,entry.implementation,...entry.verification??[]].filter(Boolean))assert.ok(read(file).length>0,file);
 }
 assert.equal(ledger.historicalCensus.currentCompletionScore,false,'A dated census cannot become a current completion claim');
});
