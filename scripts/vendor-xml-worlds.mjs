// Read-only archive inputs; publish only into this checkout's public/ and fixtures/.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {parseArchivedXml,decodeXmlMaterials,resolveTestWorldBushCopies} from './archive-xml-source.mjs';
import {decodeTvmGeometry,webTvmMesh} from './impreza-source.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),archive=path.resolve(process.argv.find(a=>a.startsWith('--archive='))?.slice(10)??path.join(root,'../GraphysX'));
const check=process.argv.includes('--check'),hash=b=>createHash('sha256').update(b).digest('hex'),media='Archive/bckup/BallZ2015.bckup/Media/';
const read=f=>fs.readFile(path.join(root,f)),json=async f=>JSON.parse(await read(f));
const output=async(f,bytes)=>{assert.ok(f.startsWith('public/')||f.startsWith('test/fixtures/xml-worlds/'));const p=path.join(root,f);if(check)assert.ok((await fs.readFile(p)).equals(bytes),'Generated file differs: '+f);else{await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,bytes);}};
const write=async(f,value)=>output(f,Buffer.from(JSON.stringify(value)));
const originals=[];
const original=async(f,pin)=>{const bytes=await fs.readFile(path.join(archive,f)),sha256=hash(bytes);if(pin)assert.equal(sha256,pin.toLowerCase(),f);originals.push({source:f,bytes:bytes.length,sha256});return bytes;};
const worlds=await json('src/content/ballz-xml-worlds.json'),copy=await json('src/content/xml-myworld-copy-scene.json'),models=[],textures=[];
const hostHeader='Archive/bckup/BallZ2015.bckup/stdafx.h',hostBytes=await original(hostHeader),enumBody=hostBytes.toString('latin1').match(/enum\s+eObjet\s*\{([^}]+)\}/)?.[1];assert.ok(enumBody);
const hostActions=Object.fromEntries(enumBody.split(',').map((name,index)=>[String(index),name.trim()]));assert.equal(hostActions[14],'PHYSICXSTATIC');assert.equal(hostActions[15],'DUPLICATE');
const texture=async(source,url)=>{if(textures.some(t=>t.url===url))return url;const bytes=await original(source);assert.ok((await read('public'+url)).equals(bytes),'Original texture mismatch: '+url);textures.push({source,url,bytes:bytes.length,sha256:hash(bytes)});return url;};
const twoWay=await texture(media+'twoway.jpg','/assets/threejs-playground/textures/twoway.jpg');
const high=worlds.tvmAssets['airplane-high'],highBytes=await original(high.path,high.sha256),highGeometry=decodeTvmGeometry(highBytes,high.path),highPayload=await json('public/assets/ports/archive-flightx-airplane.json');
const highMesh=webTvmMesh(highGeometry);for(const k of ['positions','normals','uvs','indices','groups'])assert.equal(hash(Buffer.from(JSON.stringify(highMesh[k]))),hash(Buffer.from(JSON.stringify(highPayload.meshes[0][k]))),'Native FlightX reuse: '+k);
models.push({id:'airplane-high',label:'Airplane · version détaillée',url:'/assets/ports/archive-flightx-airplane.json',assetId:'archive-flightx-airplane',source:high.path,sha256:hash(highBytes),vertices:highGeometry.vertexCount,triangles:highGeometry.triangleCount,materialGroups:highGeometry.materialCount,nativeBounds:highGeometry.bounds,coordinateMode:'web-origin',fidelity:'Existing full-precision FlightX export; source origin, six BMPs and MGR4 materials.'});
for(const name of ['FUS.BMP','HTAIL.BMP','RED.BMP','VTAIL.BMP','WHEEL.BMP','WING.BMP'])await texture(media+'Airplane/'+name,'/assets/textures/flightx/'+name);
for(const [id,a] of [['airplane-lp',worlds.tvmAssets['airplane-lp']],['level2',copy.exactTvmAssets.Level2]]){
 const source=a.path??a.source,bytes=await original(source,a.sha256),geometry=decodeTvmGeometry(bytes,source),mesh=webTvmMesh(geometry),records=decodeXmlMaterials(bytes,geometry),materials=[];
 for(const r of records){const url=!r.textureName?null:await texture(media+(id==='airplane-lp'?'Airplane/':'')+r.textureName,id==='airplane-lp'?'/assets/textures/flightx/'+r.textureName:'/assets/xml-scenes/'+r.textureName);materials.push({name:r.name,color:r.color,textureUrl:url,textureFlipY:false,specular:[.12,.12,.12],specularPower:18});}
 const usableNormals=geometry.normals.some(n=>Math.abs(n)>1e-6),visualMesh={...mesh},normalBytes=Buffer.alloc(geometry.normals.length*4);geometry.normals.forEach((n,i)=>normalBytes.writeFloatLE(n,i*4));if(!usableNormals)delete visualMesh.normals;
 const url='/assets/ports/archive-xml-'+id+'.json';await write('public'+url,{source,sourceSha256:hash(bytes),origin:'native',sourceBounds:geometry.bounds,provenance:{geometry:'Full Float32 source positions, UVs and face/material groups; explicit Z reflection. JSON canonicalizes signed zero.',sourceNormalsSha256:hash(normalBytes),usableSourceNormals:usableNormals,normalPolicy:usableNormals?'Preserved source normals.':'Source normal fields are zero/subnormal; the shared loader derives inspection normals. Original raw values remain in the pinned binary fixture.',materials:'Counted MGRP names, RGBA and original texture bytes. Shared Phong illumination is adapted.',rewoundTriangles:mesh.rewoundTriangles},meshCount:1,vertexCount:geometry.vertexCount,triangleCount:geometry.triangleCount,materialGroupCount:materials.length,meshes:[{name:id,...visualMesh,materials}]});
 await output('test/fixtures/xml-worlds/'+id+'.tvm',bytes);
 models.push({id,label:id==='airplane-lp'?'AirplaneLP · version réduite':'Level2 · maquette TVM',url,source,sha256:hash(bytes),vertices:geometry.vertexCount,triangles:geometry.triangleCount,materialGroups:materials.length,nativeBounds:geometry.bounds,coordinateMode:'web-origin',fidelity:'Fresh Float32 positions/UVs and native origin; source normals are absent, inspection normals are derived.'});
}
for(const [index,id]of [[2,'suzanne-door-gate'],[3,'suzanne-level']]){
 const a=worlds.scenes[0].objects[index].resolution.coincidentFile,bytes=await original(a.path,a.sha256),existingUrl='/assets/ports/archive-'+id+'.json',payload=await json('public'+existingUrl),url='/assets/ports/archive-xml-'+id+'.json';
 assert.equal(payload.provenance.archiveSource,a.path);
 const meshes=payload.meshes.map(m=>({...m,positions:m.positions.map((n,i)=>i%3===2?-n:n),...(m.normals?{normals:m.normals.map((n,i)=>i%3===2?-n:n)}:{}),indices:m.indices.map((n,i)=>i%3===1?m.indices[i+1]:i%3===2?m.indices[i-1]:n)}));
 await write('public'+url,{source:a.path,sourceSha256:hash(bytes),origin:'native',sourceBounds:payload.bounds,meshCount:meshes.length,vertexCount:payload.vertexCount,triangleCount:payload.triangleCount,materialGroupCount:payload.meshes.reduce((n,m)=>n+m.materials.length,0),provenance:{geometry:'Existing compact X conversion retained; explicit Z/winding reflection, no fit/recentre. Native mesh origin remains the editable pivot.',derivedFrom:existingUrl,derivedFromSha256:hash(await read('public'+existingUrl)),fidelity:'Positions retain the earlier rounded X conversion; normals are derived by the shared loader.',interpretation:'The XML table calls type14 DUPLICATE; the later compiled C++ enum calls it PHYSICXSTATIC. File paths are rebased explicitly.'},meshes});
 models.push({id,label:id==='suzanne-level'?'Suzanne1 · maillage complet':'Suzanne1 · DoorGate',url,source:a.path,sha256:hash(bytes),vertices:payload.vertexCount,triangles:payload.triangleCount,materialGroups:payload.meshes.reduce((n,m)=>n+m.materials.length,0),nativeBounds:payload.bounds,coordinateMode:'web-origin',alphaTest:.02,fidelity:'Existing compact text-X geometry with its native pivot; optional later-C++ interpretation and explicit path rebasing. Alpha-test intent follows CLMeshX; the threshold is a current adapter.'});
 for(const m of payload.meshes)for(const material of m.materials??[])if(material.textureUrl){const leaf=material.textureUrl.split('/').at(-1);await texture(media+leaf,material.textureUrl);}
}
const librarySource=media+'ObjectLibrary.xml',setupSource='Archive/bckup/3DScenes.cpp';
const libraryBytes=await original(librarySource,'4bf51e84f92084e8be2b91214391bfa8839b29bceb4c942187dd73b2b04af432');
const setupBytes=await original(setupSource,'2fb0a6388d1275c4ac545cf38a47e1086ee38bfaf6f656ea98cdea761f68e445');
let bushCopies;
const documents=[];
for(const s of [worlds.scenes[0],copy.sourceDocument,worlds.scenes[1]]){
 const bytes=await original(s.source,s.sha256),xml=bytes.toString('utf8'),parsed=parseArchivedXml(xml);assert.ok(Buffer.from(xml).equals(bytes));assert.equal(parsed.objects.length,s.objectCount);assert.deepEqual(parsed.actions,s.actions);
 for(const [i,record]of parsed.objects.entries())for(const key of ['name','action','type','enabled','mass','meshControlled','newtonMaterial','position','rotation','scale','pathToMesh','textureName'])assert.deepEqual(record[key],s.objects[i][key],s.id+'/'+i+'/'+key);
 const verifiedCopies=s.id==='testworld'?
  resolveTestWorldBushCopies(parsed.objects,libraryBytes.toString('utf8'),setupBytes.toString('latin1')):null;
 if(verifiedCopies)bushCopies=verifiedCopies;
 const objects=parsed.objects.map(record=>{
  const leaf=record.pathToMesh.split(/[\\/]+/).at(-1)?.toLowerCase(),modelId=({ 'airplane.tvm':'airplane-high','airplanelp.tvm':'airplane-lp','level2.tvm':'level2' })[leaf];
  const primitive=['PHYSICCUBE','PHYSICSPHERE','PHYSICSCYLINDER','PHYSICCONE'].includes(record.action);
  const repairModelId=record.action==='DUPLICATE'?({'suzanne1.doorgate.x':'suzanne-door-gate','suzanne1.blend.x':'suzanne-level'})[leaf]:undefined;
  const isBushCopy=verifiedCopies?.copyIndices.includes(record.index);
  const resolution=isBushCopy?'source-duplicate-unresolved-model':record.action==='DUPLICATE'?'invalid-duplicate-target':primitive?'source-primitive':modelId?'source-model':'unresolved-file';
  return {record,resolution,resolutionBasis:isBushCopy?'archive-cross-reference':'embedded-document-actions',hostAction:hostActions[record.type],...modelId&&record.action!=='DUPLICATE'?{modelId}:{},...repairModelId?{repairModelId}:{},...isBushCopy?{duplicateTargetIndex:verifiedCopies.targetIndex}:{}};
 });
 documents.push({id:s.id,label:({'myworld':'MyWorld','myworld-copy':'MyWorld Copy','testworld':'TestWorld'})[s.id],source:s.source,sha256:hash(bytes),sourceBytes:bytes.length,sourceXmlBase64:bytes.toString('base64'),actions:parsed.actions,objects});
}
assert.ok(bushCopies, 'Missing TestWorld copy evidence');
const builder=await original('Archive/bckup/BallZ2015.bckup/SceneBuilder.cpp','a932940825943fbe8f3e958176310aff2390cda08efba05d3b20b534be39454f');
assert.match(builder.toString('latin1'),/void CSceneBuilder::Serialize[\s\S]*?Find3DObjectWithName\(cName\)[\s\S]*?Obj->Pos->x = nativemesh->Mesh->GetPosition\(\)\.x;[\s\S]*?Obj->Pos->y = nativemesh->Mesh->GetPosition\(\)\.y;[\s\S]*?Obj->Pos->z = nativemesh->Mesh->GetPosition\(\)\.z;[\s\S]*?serializer->Serialize\(xmlFile, Obj\)/);
for(const file of ['SceneBuilder.h','MeshFactory.cpp','MeshFactory.h'])await original('Archive/bckup/BallZ2015.bckup/'+file);
const containers=['AtmelCubx/AtmelCubx63_2003.rar','Yanik C++ BCKUP/Media/Models/CubXScene.rar'];for(const file of containers)await original(file);
const datalake=path.resolve(process.argv.find(a=>a.startsWith('--datalake='))?.slice(11)??'E:/Media/Datalake'),duplicateDocuments=[];
for(const folder of ['dump/BallZ2015','Codes/BallZ2015'])for(const doc of documents){
 const file=path.join(datalake,folder,doc.source),bytes=await fs.readFile(file);assert.equal(hash(bytes),doc.sha256,'Alternate document differs: '+file);duplicateDocuments.push({source:file.replaceAll('\\','/'),bytes:bytes.length,sha256:hash(bytes),matchesDocument:doc.id});
}
await write('public/assets/ports/archive-xml-worlds-v2.json',{
 schema:'graphysx.archive-xml-worlds/v1',documents,models,textures,originals,primitiveTexture:{id:'two-way',url:twoWay},
 hostDispatch:{source:hostHeader,sha256:hash(hostBytes),actions:hostActions,rule:'SceneBuilder dispatches the compiled eObjet value; it does not consult the XML Actions string.'},
 evidence:{
  faithful:['Les 19 enregistrements des trois XML, leurs propres tables de types, noms, placements, dimensions et métadonnées physiques.','Les deux versions distinctes de l’avion, Level2.TVM, leurs vraies géométries, textures et pivots.','Les deux copies de Bushx1 gardent leur cible recoupée dans la bibliothèque d’objets et le C++, ainsi que leurs champs XML d’origine.'],
  adapted:['Le moteur actuel inverse Z ; caméra et éclairage sont des aides de visite. Aucune disposition des objets n’est réinventée.','Le type 14 est DUPLICATE dans MyWorld, mais PHYSICXSTATIC dans le code C++ conservé. Le mode Compatibilité C++ affiche les deux vrais fichiers X avec leurs chemins rétablis ; la lecture de la table XML reste disponible.','Les deux X gardent leurs conversions compactes et leurs pivots natifs. Les TVM LP et Level2 sont redécodés à pleine précision ; leurs normales nulles/subnormales sont remplacées par des normales d’inspection calculées.','Les primitives gardent les dimensions et paramètres sources avec les générateurs actuels. Les sphères 24 × 24 utilisent un maillage v2 pour conserver leur équateur et leur vrai rayon.'],
  unestablished:['ArcheChinois.TVM et bush1.X restent à retrouver. Les copies de Bushx1 attendent le même modèle que leur cible.','La version précise du chargeur qui accompagnait chaque XML n’est pas établie ; les divergences de tables sont conservées au lieu d’affirmer qu’une interprétation est la seule originale.','Les XML ne définissent ni caméra, ni éclairage, ni ciel, ni gravité, ni pas physique, ni règles de jeu. La composition est présentée figée ; masses et matériaux Newton sont conservés comme métadonnées.']
 },
 research:{reviewed:'2026-12-11',roots:[archive.replaceAll('\\','/'),datalake.replaceAll('\\','/')],namedUnresolved:['ArcheChinois.TVM','bush1.X'],containerIndices:containers,duplicateDocuments,bushCopies:{...bushCopies,librarySource,setupSource},scope:'Read-only filename sweep, native XML/code references, six byte-identical document comparisons and two relevant RAR directory listings. Not a claim that all compressed or offline sources were searched.'}
});
console.log(JSON.stringify({check,documents:documents.length,sourceRecords:documents.reduce((n,d)=>n+d.objects.length,0),sourceRenderable:documents.reduce((n,d)=>n+d.objects.filter(o=>o.resolution==='source-primitive'||o.modelId).length,0),optionalRepairs:documents.reduce((n,d)=>n+d.objects.filter(o=>o.repairModelId).length,0),models:models.length,textures:textures.length,originalFiles:originals.length}));
