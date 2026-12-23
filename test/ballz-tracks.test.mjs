import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {importBrowserModule} from './support/import-browser-module.mjs';
import {validateStoredSceneDefinition,applyCommands} from '../server/scene-commands.mjs';
import {productAssetManifest} from '../scripts/product-assets.mjs';
const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url));
const json=file=>JSON.parse(read(file));
const source=json('public/assets/ports/archive-ballz-tracks.json'),family=json('src/content/ballz-slide-track-family.json');
const {buildBallzTracks,trackViewCommands,ATMEL_MARKERS,atmelMarkerId}=await importBrowserModule(new URL('../src/archive-ballz-tracks-scene.ts',import.meta.url));
test('seven source studies retain every native position, normal, UV, triangle and material assignment',()=>{
 assert.equal(createHash('sha256').update(read('src/content/ballz-slide-track-family.json')).digest('hex'),source.source.familySha256);
 for(const record of source.models.filter(m=>m.id!=='slide1-stockroom-revision')){
  const original=record.id==='ball-tvm-atmel'?family.selectedCompanion:family.assets.find(a=>a.id===record.id),payload=json('public'+record.url),mesh=payload.meshes[0];
  assert.deepEqual(mesh.positions,original.geometry.positions);assert.deepEqual(mesh.indices,original.geometry.indices);assert.deepEqual(mesh.uvs,original.geometry.uvs);
  if(original.geometry.normals.some(n=>Math.abs(n)>1e-6))assert.deepEqual(mesh.normals,original.geometry.normals);
  assert.equal(mesh.groups.reduce((n,g)=>n+g.count,0),original.triangleCount*3);
  for(const group of mesh.groups)assert.ok(original.geometry.materialIndexByTriangle.slice(group.start/3,(group.start+group.count)/3).every(n=>n===group.materialIndex));
 }
 assert.equal(source.models.find(m=>m.id==='slide1-atmel-active').vertices,566);assert.equal(source.models.find(m=>m.id==='slide1-stockroom-revision').vertices,282);
 assert.ok(!source.ids.includes('slide-long1')&&!source.ids.includes('pipe1'));
});
test('ordinary v2 views preserve authored edits and keep trial physics separate from native references',()=>{
 let doc=buildBallzTracks(source);validateStoredSceneDefinition(doc);assert.equal(doc.entities.filter(e=>e.type==='model').length,13);
 assert.ok(doc.entities.find(e=>e.id==='tracks-source-level-steps-pose').tags.includes('unestablished:host-pose'));
 assert.ok(doc.entities.find(e=>e.id==='tracks-source-slide1-atmel-active-pose').tags.includes('source:host-pose'));
 const model=doc.entities.find(e=>e.id==='tracks-source-slide1-atmel-active-model');model.label='My native slope';doc.entities.push({id:'my-addition',type:'box'});
 for(const [id,view] of [[source.ids[0],'trial'],['level-steps','source'],[source.ids[0],'compare']]){
  doc=applyCommands(doc,trackViewCommands(source,doc,id,view)).definition;validateStoredSceneDefinition(doc);
  assert.equal(doc.entities.find(e=>e.id===model.id).label,'My native slope');assert.ok(doc.entities.some(e=>e.id==='my-addition'));
  const ball=doc.entities.find(e=>e.id==='tracks-trial-ball');assert.equal(!!ball.physics,view==='trial');assert.equal(ball.parentId,undefined);
  assert.ok(!doc.entities.find(e=>e.id==='tracks-ball-source').physics);
  if(view==='trial'){assert.equal(ball.physics.mass,5000);assert.equal(ball.physics.collider,'convex-hull');assert.equal(doc.entities.find(e=>e.id==='tracks-trial-slide').physics.collider,'trimesh');assert.ok(Math.abs(doc.environment.physics.gravity[1]+9.800908285)<1e-9);}
 }
});
test('all four original texture bytes and all model URLs are included in production',async()=>{
 const manifest=await productAssetManifest(),files=new Set(manifest.files);
 for(const model of source.models)assert.ok(files.has(model.url),model.url);
 for(const texture of source.textures){assert.ok(files.has(texture.url),texture.url);assert.equal(createHash('sha256').update(read('public'+texture.url)).digest('hex'),texture.sha256);}
 const steps=json('public'+source.models.find(m=>m.id==='level-steps').url);
 assert.equal(steps.meshes[0].materials.filter(m=>m.textureUrl).length,3);assert.ok(steps.meshes[0].materials.every(m=>m.textureFlipY===false));
});

test('the versioned Atmel constructor keeps all 100 debug spheres and preserves both published catalogs',async()=>{
 const v1='public/assets/ports/archive-ballz-tracks.json',v2='public/assets/ports/archive-ballz-tracks-v2.json',v3='public/assets/ports/archive-ballz-tracks-v3.json';
 const digest=file=>createHash('sha256').update(read(file)).digest('hex');
 assert.equal(digest(v1),'f46c7af2e8330d52d498e9d6f536dd242becbba145537f57ce85d1f8ead824f4');
 assert.equal(digest(v2),'7c10cbf95d8b740976c6bc7733d4fa8af2582b06cb99a21bf34d8f96f5f4a5ac');
 const updated=json(v3);
 assert.equal(updated.source.previousSha256,digest(v2));
 assert.deepEqual(updated.models,json(v2).models);
 const published=new Set((await productAssetManifest()).files);
 for(const file of [v1,v2,v3])assert.ok(published.has(file.slice('public'.length)));
 const id=updated.ids[0],rings=updated.assembly.rings;
 assert.deepEqual(rings.geometry,{type:'sphere',radius:20,slices:12,stacks:12,color:'#ffff00'});
 assert.deepEqual(rings.step,[10,-1,10]);
 assert.deepEqual(updated.assembly.camera.offset,[0,350,300]);
 assert.ok(updated.source.code.some(file=>file.path.endsWith('/Anneau.cpp')));
 let doc=buildBallzTracks(updated);
 const group=()=>doc.entities.find(e=>e.id===ATMEL_MARKERS);
 const markers=()=>doc.entities.filter(e=>e.parentId===ATMEL_MARKERS);
 assert.equal(group().parentId,'tracks-source-'+id);assert.equal(group().visible,false);
 assert.equal(markers().length,100);
 for(const [i,marker] of markers().entries()){
  assert.equal(marker.id,atmelMarkerId(i));assert.equal(marker.type,'sphere');
  assert.deepEqual(marker.transform.position,[10*i,100-i,i===0?-0:-10*i]);
  assert.equal(marker.geometry.radius,20);assert.equal(marker.material.color,'#ffff00');assert.equal(marker.physics,undefined);
 }
 markers()[0].label='My first marker';
 for(const [selected,view] of [[id,'markers'],[id,'trial'],['level-steps','source'],[id,'markers']]){
  doc=applyCommands(doc,trackViewCommands(updated,doc,selected,view)).definition;validateStoredSceneDefinition(doc);
  assert.equal(group().visible,view==='markers');assert.equal(markers()[0].label,'My first marker');
  assert.equal(doc.entities.find(e=>e.id==='tracks-source-'+id).visible,view==='markers');
 }
});

test('the BallZ2015 Level1 master keeps all 23 material slots and can be opened independently',async()=>{
 const updated=json('public/assets/ports/archive-ballz-tracks-v2.json'),id='level1-ballz2015';
 assert.deepEqual(updated.ids,[...source.ids,id]);
 const model=updated.models.find(record=>record.id===id),asset=json('public'+model.url),mesh=asset.meshes[0];
 assert.deepEqual([model.vertices,model.triangles,model.materialGroups],[460,276,23]);
 assert.equal(asset.sourceSha256,updated.lineage.level1Copy);
 assert.equal(mesh.groups.reduce((count,group)=>count+group.count,0),276*3);
 assert.equal(mesh.materials.length,23);
 assert.equal(new Set(mesh.materials.map(material=>material.textureUrl)).size,3);
 assert.deepEqual(updated.lineage.world1GeometryAliases.map(alias=>alias.matchedMasterFaces),[528,528]);
 const doc=buildBallzTracks(updated,id);validateStoredSceneDefinition(doc);
 assert.equal(doc.entities.filter(e=>e.type==='model').length,14);
 assert.equal(doc.entities.find(e=>e.id==='tracks-source-'+id).visible,true);
 assert.equal(doc.entities.find(e=>e.id==='tracks-source-'+source.ids[0]).visible,false);
 assert.ok(doc.entities.find(e=>e.id==='tracks-source-'+id+'-pose').tags.includes('unestablished:host-pose'));
 const published=new Set((await productAssetManifest()).files);
 assert.ok(published.has(model.url));assert.ok(published.has('/assets/ports/archive-ballz-tracks.json'));
 for(const texture of updated.textures){assert.ok(published.has(texture.url));assert.equal(createHash('sha256').update(read('public'+texture.url)).digest('hex'),texture.sha256);}
});

test('Slide 1A and RacinX retain their distinct constructor assemblies and editable source objects',async()=>{
 const updated=json('public/assets/ports/archive-ballz-tracks-v3.json');
 const evidence=json('src/content/legacy-ballz-hosts.json');
 const {buildLegacyBallzHost,buildRacinxPhysics,RACINX_CHASE}=await importBrowserModule(new URL('../src/archive-legacy-ballz-hosts.ts',import.meta.url));
 const published=new Set((await productAssetManifest()).files);
 for(const id of ['slide1a-legacy-active','ballz-track1']){
  const doc=buildLegacyBallzHost(updated,id);validateStoredSceneDefinition(doc);
  assert.equal(doc.id,evidence.hosts[id].id);assert.equal(doc.rules,undefined);
  const rings=doc.entities.filter(e=>e.tags?.includes('legacy-host-ring'));
  assert.equal(rings.length,100);
  for(const [i,ring] of rings.entries()){
   const y=id==='ballz-track1'?-397:100-i;
   assert.deepEqual(ring.transform.position,[10*i,y,-10*i||0]);
   assert.equal(ring.parentId,'legacy-host-native-stage');
   if(id==='ballz-track1'){assert.equal(ring.asset.id,'archive-racinx-ring');assert.deepEqual(ring.transform.scale,[.25,.25,.25]);}
   else{assert.equal(ring.type,'sphere');assert.equal(ring.geometry.radius,20);}
  }
  for(const e of doc.entities.filter(e=>e.type==='model'))assert.ok(published.has(e.asset.url),e.asset.url);
  if(id==='ballz-track1'){
   const shell=doc.entities.find(e=>e.id==='legacy-host-shell'),ctrl=doc.entities.find(e=>e.id==='legacy-host-control');
   assert.equal(shell.asset.id,'archive-ballshell');assert.equal(ctrl.asset.id,'archive-ballctrl');
   assert.equal(Object.values(shell.modelMaterialOverrides)[0].opacity,.5);
   assert.deepEqual(ctrl.transform.scale,[.8,.8,.8]);assert.equal(doc.environment.sky,'clearblue');
   assert.deepEqual(evidence.hosts[id].ball.position,[-20,310,225]);
   assert.deepEqual(evidence.hosts[id].camera.chaseOffset,[25,100,30]);
  }else{
   const ball=doc.entities.find(e=>e.id==='legacy-host-ball');assert.deepEqual(ball.transform.scale,[1,1,1]);
   assert.deepEqual(evidence.hosts[id].ball.position,[0,0,0]);
  }
 }
 assert.ok(evidence.media.every(entry=>entry.copies.length===2&&entry.sha256.length===64));
 const physical=buildRacinxPhysics(updated), bodies=physical.entities.filter(entity=>entity.physics);
 validateStoredSceneDefinition(physical);
 assert.equal(physical.id,'archive-racinx-ballz-physics');
 assert.equal(physical.rules,undefined);
 assert.deepEqual(physical.environment.physics.gravity,[0,-9.800908285,0]);
 assert.equal(bodies.length,103);
 assert.ok(bodies.every(entity=>!entity.parentId&&entity.physics.collider==='convex-hull'));
 assert.equal(bodies.filter(entity=>entity.physics.mode==='static').length,101);
 const dynamic=bodies.filter(entity=>entity.physics.mode==='dynamic');
 assert.deepEqual(dynamic.map(e=>e.id),['legacy-host-shell','legacy-host-control']);
 assert.ok(dynamic.every(e=>e.physics.mass===50&&e.physics.linearDamping===.00001&&e.physics.angularDamping===.00001));
 assert.deepEqual(dynamic.map(e=>e.transform.position),[[-20,310,-225],[-20,310,-225]]);
 assert.deepEqual(physical.entities.find(e=>e.id==='legacy-host-ring-100').transform.position,[990,-397,-990]);
 assert.deepEqual(RACINX_CHASE,{initial:[400,300,-200],offset:[25,100,-30],fov:45});
});
