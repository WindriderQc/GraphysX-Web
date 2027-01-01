import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {parseArchivedXml,decodeXmlMaterials} from '../scripts/archive-xml-source.mjs';
import {decodeTvmGeometry,webTvmMesh} from '../scripts/impreza-source.mjs';
import {importBrowserModule} from './support/import-browser-module.mjs';
import {validateStoredSceneDefinition,applyCommands} from '../server/scene-commands.mjs';
import {productAssetManifest} from '../scripts/product-assets.mjs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url)),json=f=>JSON.parse(read(f)),hash=b=>createHash('sha256').update(b).digest('hex');
const source=json('public/assets/ports/archive-xml-worlds-v2.json');
const {buildXmlWorlds,xmlObjectId,xmlViewCommands,readXmlSourceRecord,XML_DOMINUS_BUSH_TAG,activeXmlDocument,exportXmlPositions,importXmlPositions}=await importBrowserModule(new URL('../src/archive-xml-worlds-scene.ts',import.meta.url));

test("Studio position transfers preserve both XML layouts, duplicate names and unresolved pivots", () => {
  for (const doc of source.documents) {
    const scene = buildXmlWorlds(source, doc.id);
    assert.equal(activeXmlDocument(source, scene), doc);
    const original = Buffer.from(doc.sourceXmlBase64, "base64").toString();
    assert.equal(exportXmlPositions(doc, scene), original);
    const moved = structuredClone(scene);
    for (const {record} of doc.objects) {
      const row = moved.entities.find(e => e.id === xmlObjectId(doc.id, record.index));
      row.transform.position = [record.index + .25, -.5, -record.index - 1];
    }
    const edited = exportXmlPositions(doc, moved);
    const parsed = parseArchivedXml(edited);
    assert.deepEqual(parsed.actions, doc.actions);
    assert.deepEqual(parsed.objects, doc.objects.map(({record}) => ({
      ...record, position: [record.index + .25, -.5, record.index + 1]
    })));
    const commands = importXmlPositions(doc, scene, edited);
    assert.equal(commands.length, doc.objects.length);
    const restored = applyCommands(scene, commands).definition;
    assert.equal(exportXmlPositions(doc, restored), edited);
    assert.deepEqual(importXmlPositions(doc, restored, edited), []);
    assert.throws(() => importXmlPositions(doc, scene, edited.replace("CUBE", "SPHERE")));
    assert.throws(() => importXmlPositions(doc, scene, edited.replace("0.25", "NaN")));
    assert.throws(() => importXmlPositions(doc, scene, edited.replace("0.25", "1e999")));
    assert.throws(() => importXmlPositions(doc, scene, edited.replace("0.25", "10001")));
    assert.throws(() => importXmlPositions(doc, scene, edited.replace(/<Object3D\b[\s\S]*?<\/Object3D>/, "")));
    const missing = structuredClone(scene);
    missing.entities = missing.entities.filter(e => e.id !== xmlObjectId(doc.id, 0));
    assert.throws(() => exportXmlPositions(doc, missing), /pivot/);
  }
});

test('original XML bytes preserve all 19 records and each document interprets its own action numbering',()=>{
 let total=0;for(const doc of source.documents){const bytes=Buffer.from(doc.sourceXmlBase64,'base64');assert.equal(hash(bytes),doc.sha256);const parsed=parseArchivedXml(bytes.toString());assert.deepEqual(parsed.actions,doc.actions);assert.deepEqual(parsed.objects,doc.objects.map(o=>o.record));total+=parsed.objects.length;}
 assert.equal(total,19);assert.equal(source.documents.find(d=>d.id==='testworld').actions[13],'DUPLICATE');assert.equal(source.documents.find(d=>d.id==='myworld').actions[13],'PHYSICXMESH');
 assert.equal(source.documents.find(d=>d.id==='myworld').actions[14],'DUPLICATE');assert.equal(source.hostDispatch.actions[14],'PHYSICXSTATIC');assert.equal(source.hostDispatch.actions[15],'DUPLICATE');
 assert.equal(source.documents.reduce((n,d)=>n+d.objects.filter(o=>o.resolution==='source-primitive'||o.modelId).length,0),13);assert.equal(source.documents.reduce((n,d)=>n+d.objects.filter(o=>o.repairModelId).length,0),2);
 assert.throws(()=>parseArchivedXml('<!DOCTYPE x><CScene3D/>'));assert.throws(()=>parseArchivedXml('<CScene3D><Actions>0=CUBE</Actions><Object3D></CScene3D>'));
});
test('TestWorld preserves both corroborated Bushx1 targets and the original empty XML fields',()=>{
 const testWorld=source.documents.find(d=>d.id==='testworld');
 const copies=testWorld.objects.filter(o=>o.record.action==='DUPLICATE');
 const evidence=source.research.bushCopies;
 assert.deepEqual(copies.map(o=>[o.record.index,o.duplicateTargetIndex,o.record.pathToMesh]),[[6,5,''],[7,5,'']]);
 assert.ok(copies.every(o=>o.resolution==='source-duplicate-unresolved-model'&&!o.modelId));
 assert.deepEqual(evidence.libraryCopies,['Bushx1_1','Bushx1_2']);
 assert.deepEqual(evidence.nativePositions.slice(1),copies.map(o=>o.record.position));
 assert.ok([evidence.librarySource,evidence.setupSource].every(file=>
  source.originals.some(pin=>pin.source===file&&/^[a-f0-9]{64}$/.test(pin.sha256))));
 const scene=JSON.parse(JSON.stringify(buildXmlWorlds(source,'testworld')));
 validateStoredSceneDefinition(scene);
 for(const {record,duplicateTargetIndex} of copies){
  const copy=scene.entities.find(e=>e.id===xmlObjectId(testWorld.id,record.index));
  assert.equal(copy.type,'group');
  assert.equal(copy.parentId,'xml-testworld');
  assert.ok(copy.tags.includes('xml-duplicate-of:'+xmlObjectId(testWorld.id,duplicateTargetIndex)));
  assert.deepEqual(readXmlSourceRecord(copy),record);
 }
});
test('fresh binary TVM fixtures retain full native Float32 data, groups and original MGRP bindings',()=>{
 for(const id of ['airplane-lp','level2']){const bytes=read('test/fixtures/xml-worlds/'+id+'.tvm'),model=source.models.find(m=>m.id===id),raw=decodeTvmGeometry(bytes,model.source),expected=webTvmMesh(raw),payload=json('public'+model.url),actual=payload.meshes[0];assert.equal(hash(bytes),model.sha256);assert.equal(payload.bounds,undefined,'Native coordinates must not be auto-centred or fitted');
  for(const field of ['positions','uvs','indices','groups'])assert.equal(hash(Buffer.from(JSON.stringify(actual[field]))),hash(Buffer.from(JSON.stringify(expected[field]))),id+'/'+field+' retains every JSON-canonical source value');
  assert.equal(payload.provenance.usableSourceNormals,false);assert.ok(raw.normals.every(n=>Math.abs(n)<=1e-6));assert.equal(actual.normals,undefined,'Do not shade with zero/subnormal source normals');
  const materials=decodeXmlMaterials(bytes,raw);assert.equal(actual.materials.length,materials.length);for(const [i,m]of materials.entries()){assert.deepEqual(actual.materials[i].color,m.color);assert.equal(actual.materials[i].textureFlipY,false);if(m.textureName)assert.ok(actual.materials[i].textureUrl.endsWith('/'+m.textureName));}
 }
 const high=source.models.find(m=>m.id==='airplane-high'),low=source.models.find(m=>m.id==='airplane-lp');assert.ok(high.nativeBounds.size[0]/low.nativeBounds.size[0]>99.99);assert.ok(high.nativeBounds.size[0]/low.nativeBounds.size[0]<100.01);
});
test('ordinary v2 entities preserve unresolved records, source metadata, native units and physical primitive dimensions',()=>{
 const definition=buildXmlWorlds(source);validateStoredSceneDefinition(definition);
 const sourceEntities=definition.entities.filter(e=>!e.tags?.includes(XML_DOMINUS_BUSH_TAG));
 assert.equal(sourceEntities.filter(e=>e.type==='model').length,6);
 assert.equal(sourceEntities.length,25,'One source record maps to one editable entity');
 for(const doc of source.documents)for(const {record:r}of doc.objects){const entity=definition.entities.find(e=>e.id===xmlObjectId(doc.id,r.index));assert.ok(entity);assert.deepEqual(readXmlSourceRecord(entity),r);assert.deepEqual(entity.transform.position,[r.position[0],r.position[1],-r.position[2]]);assert.ok(entity.tags.length<=32);assert.ok(entity.tags.every(t=>t.length<=128));assert.ok(!entity.physics,'Source physics metadata must not invent a host simulation');}
 const cylinder=definition.entities.find(e=>e.id==='xml-myworld-object-1');assert.equal(cylinder.geometry.radius,.05);assert.equal(cylinder.geometry.height,.1);assert.equal(cylinder.geometry.radialSegments,12);assert.deepEqual(cylinder.transform.rotationDegrees,[0,0,-90]);
 const sphere=definition.entities.find(e=>e.id==='xml-myworld-copy-object-1');assert.equal(sphere.type,'mesh');assert.equal(sphere.mesh.positions.length,25*25*3);for(let axis=0;axis<3;axis++){const values=sphere.mesh.positions.filter((_,i)=>i%3===axis);assert.equal(Math.min(...values),-1);assert.equal(Math.max(...values),1);}
 const unresolved=definition.entities.find(e=>e.id==='xml-myworld-copy-object-4');assert.equal(unresolved.type,'group');assert.ok(!definition.entities.some(e=>e.parentId===unresolved.id));
 for(const model of source.models)assert.equal(json('public'+model.url).bounds,undefined,'The editable model pivot must stay at the source origin');
 assert.deepEqual(readXmlSourceRecord(JSON.parse(JSON.stringify(unresolved))),source.documents[1].objects[4].record);
 const corrupted=structuredClone(unresolved);corrupted.tags=corrupted.tags.filter(t=>!t.startsWith('xml-record:0/'));assert.throws(()=>readXmlSourceRecord(corrupted));
});
test('the optional Dominus bushes inherit the three preserved TestWorld poses',async()=>{
 const assets=new Set((await productAssetManifest()).files);
 const visibleBushes=definition=>definition.entities.filter(e=>e.tags?.includes(XML_DOMINUS_BUSH_TAG)&&e.visible);
 let scene=buildXmlWorlds(source,'testworld');
 assert.deepEqual(visibleBushes(scene),[]);
 scene=applyCommands(scene,xmlViewCommands(source,scene,'testworld','dominus')).definition;
 validateStoredSceneDefinition(scene);
 const bushes=visibleBushes(scene);
 assert.deepEqual(bushes.map(e=>e.parentId),[5,6,7].map(index=>xmlObjectId('testworld',index)));
 for(const bush of bushes){
  const owner=scene.entities.find(e=>e.id===bush.parentId);
  assert.equal(owner.type,'group');
  assert.deepEqual(owner.transform.scale,[.1,.1,.1]);
  assert.equal(bush.asset.colorKey,'#ff00ff');
  assert.ok(assets.has(bush.asset.url));
  const payload=json('public'+bush.asset.url);
  assert.equal(payload.bounds,undefined);
  assert.equal(payload.vertexCount,20);
  assert.match(payload.source,/Dominus Art\/bush_01\.x$/);
  assert.ok(assets.has(payload.meshes[0].materials[0].textureUrl));
 }
 assert.deepEqual(visibleBushes(applyCommands(scene,xmlViewCommands(source,scene,'testworld','source')).definition),[]);
});
test('view/focus/repair transactions are valid and retain user edits and all hidden source data',()=>{
 let definition=buildXmlWorlds(source);definition.entities.find(e=>e.id==='xml-myworld-copy-object-5').label='My authored airplane';definition.entities.push({id:'my-model',type:'model',asset:{url:source.models[1].url,format:'graphysx-mesh-json'}});
 for(const [id,view,focus,alone]of [['myworld','repaired',2,true],['testworld','source',null,false],['myworld-copy','source',5,false]]){definition=applyCommands(definition,xmlViewCommands(source,definition,id,view,focus,alone)).definition;validateStoredSceneDefinition(definition);assert.equal(definition.entities.find(e=>e.id==='xml-myworld-copy-object-5').label,'My authored airplane');assert.ok(definition.entities.some(e=>e.id==='my-model'));assert.equal(definition.entities.find(e=>e.id==='xml-myworld-object-2').visible,view==='repaired');for(const doc of source.documents)for(const {record:r}of doc.objects)assert.deepEqual(readXmlSourceRecord(definition.entities.find(e=>e.id===xmlObjectId(doc.id,r.index))),r);}
});
test('the product includes the complete XML manifest, every original model and all nine texture resources',async()=>{
 const files=new Set((await productAssetManifest()).files);assert.ok(files.has('/assets/ports/archive-xml-worlds-v2.json'));for(const m of source.models)assert.ok(files.has(m.url),m.url);assert.equal(source.textures.length,9);for(const t of source.textures){assert.ok(files.has(t.url),t.url);assert.equal(hash(read('public'+t.url)),t.sha256);}
 const previous='/assets/ports/archive-xml-worlds.json';
 assert.ok(files.has(previous));
 assert.equal(hash(read('public'+previous)),'c808ff4dc59100a067be375b3affa8a910e735e60daff62dd9930937d8b6d5fe');
});
