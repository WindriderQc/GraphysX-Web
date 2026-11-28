// Publish the already-audited TVM geometry without writing to any source archive.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const archive=path.resolve(process.argv.find(a=>a.startsWith('--archive='))?.slice(10)??path.join(root,'../GraphysX'));
const check=process.argv.includes('--check'),hash=b=>createHash('sha256').update(b).digest('hex');
const read=file=>fs.readFile(path.join(root,file));
const family=JSON.parse(await read('src/content/ballz-slide-track-family.json'));
const familyBytes=await read('src/content/ballz-slide-track-family.json');
const ids=['slide1-atmel-active',...family.remainingGallery.assetIds];
const labels=['Slide 1 · Atmel','Slide 1A','Level.Slides','Level.Steps','Slide Bump','Slide Bump · GridTex','BallZ Track 1'];
const output=async(file,value)=>{const bytes=Buffer.from(JSON.stringify(value));if(check)assert.deepEqual(await read(file),bytes,file);else await fs.writeFile(path.join(root,file),bytes);};
const bounds=positions=>{const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<positions.length;i++) {const a=i%3;min[a]=Math.min(min[a],positions[i]);max[a]=Math.max(max[a],positions[i]);}return {min,max,size:max.map((n,a)=>n-min[a])};};
const textures=Object.values(family.remainingGallery.textureCatalog);
for(const t of textures){const original=await fs.readFile(t.source);assert.equal(hash(original),t.sha256.toLowerCase(),t.source);assert.deepEqual(await read('public'+t.browserPath),original);}
const models=[];
for(const [index,id] of [...ids,'ball-tvm-atmel'].entries()){
 const a=id==='ball-tvm-atmel'?family.selectedCompanion:family.assets.find(a=>a.id===id);assert.ok(a?.geometry,id);
 const original=await fs.readFile(path.isAbsolute(a.source)?a.source:path.join(archive,a.source));assert.equal(hash(original),a.sha256.toLowerCase(),a.source);
 const g=a.geometry;assert.equal(g.positions.length,a.vertexCount*3);assert.equal(g.indices.length,a.triangleCount*3);assert.equal(g.normals.length,g.positions.length);assert.ok(g.indices.every(i=>Number.isInteger(i)&&i>=0&&i<a.vertexCount));
 const hosted=id==='slide1-atmel-active'||id==='ball-tvm-atmel'||id==='slide1a-legacy-active'||id==='ballz-track1';
 const count=Math.max(1,...g.materialIndexByTriangle.map(n=>n+1)),std=family.sourceBehavior.selectedAssembly.material;
 const materials=Array.from({length:count},(_,slot)=>{const record=a.embeddedMaterialRecords?.find(m=>m.materialIndex===slot);const zero=record?.rgbaSlots.flat().every(n=>n===0);const texture=!hosted&&record?.textureName?textures.find(t=>t.embeddedName.toLowerCase()===record.textureName.toLowerCase()):null;
  return {name:hosted?'Source StdMat '+slot:record?.name||'Inspection '+slot,color:hosted?std.diffuse:record&&!zero?record.rgbaSlots[0]:[.57,.64,.69,1],specular:hosted?std.specular:[.12,.12,.12],specularPower:hosted?std.power:20,emissive:hosted?std.emissive:[0,0,0],textureUrl:texture?.browserPath??null,textureFlipY:false};});
 const groups=[];for(let start=0;start<a.triangleCount;){const materialIndex=g.materialIndexByTriangle[start]??0;let end=start+1;while(end<a.triangleCount&&(g.materialIndexByTriangle[end]??0)===materialIndex)end++;groups.push({start:start*3,count:(end-start)*3,materialIndex});start=end;}
 const nativeBounds=bounds(g.positions),url='/assets/ports/archive-ballz-'+id+'.json',normalsPresent=g.normals.some(n=>Math.abs(n)>1e-6);
 const payload={source:a.source,sourceSha256:a.sha256.toLowerCase(),provenance:{geometry:'Audited TVM positions, UVs, triangle order and material assignments retained.',presentation:hosted?'Source host StdMat overrides every slot; shared Phong lighting is adapted.':'Embedded first RGBA/texture bindings retained; shared Phong BRDF and zero-material fallback are adapted.',coordinateSystem:'Native TV3D coordinates; shared loader reflects Z.',rawMaterialRecords:a.embeddedMaterialRecords??[]},meshCount:1,vertexCount:a.vertexCount,triangleCount:a.triangleCount,materialGroupCount:count,bounds:nativeBounds,meshes:[{name:id,vertexCount:a.vertexCount,triangleCount:a.triangleCount,positions:g.positions,indices:g.indices,uvs:g.uvs,...normalsPresent?{normals:g.normals}:{},groups,materials}]};
 await output('public'+url,payload);
 const evidence=family.remainingGallery.assets.find(m=>m.id===id);
 models.push({id,label:labels[index]??'Ball.tvm · Atmel',url,source:a.source,sourceSha256:a.sha256.toLowerCase(),vertices:a.vertexCount,triangles:a.triangleCount,bounds:nativeBounds,host:evidence?.host??(id==='slide1-atmel-active'?family.sourceBehavior.selectedAssembly.slide:null),normalization:evidence?.normalization??family.selection.displayNormalization,materialGroups:count});
}
const revision=family.assets.find(a=>a.id==='slide1-stockroom-revision');const revisionBytes=await fs.readFile(path.join(archive,revision.source));assert.equal(hash(revisionBytes),revision.sha256.toLowerCase());
const previous=JSON.parse(await read('public/assets/ports/archive-tvm-slide1.json'));assert.equal(previous.vertexCount,revision.vertexCount);assert.equal(previous.triangleCount,revision.triangleCount);
models.push({id:revision.id,label:'Slide 1 · révision StockRoom',url:'/assets/ports/archive-tvm-slide1.json',source:revision.source,sourceSha256:revision.sha256.toLowerCase(),vertices:revision.vertexCount,triangles:revision.triangleCount,bounds:previous.bounds,host:null,normalization:null,materialGroups:1});
const references=['AtmelCubx/AtmelCubx/BallZ.cpp','AtmelCubx/AtmelCubx/Level.cpp','AtmelCubx/AtmelCubx/Ball.cpp','AtmelCubx/AtmelCubx/Area.cpp','Yanik C++ BCKUP/RacinX/3DScenes.h'];
const code=[];for(const file of references){const bytes=await fs.readFile(path.join(archive,file));code.push({path:file,sha256:hash(bytes)});}
await output('public/assets/ports/archive-ballz-tracks.json',{schema:'graphysx.archive-ballz-tracks/v1',source:{family:'src/content/ballz-slide-track-family.json',familySha256:hash(familyBytes),code},ids,models,textures:textures.map(t=>({url:t.browserPath,source:t.source,sha256:t.sha256.toLowerCase()})),assembly:family.sourceBehavior.selectedAssembly,aliases:family.remainingGallery.excludedAliases,evidence:{faithful:['Sept maquettes distinctes avec leurs vrais sommets, triangles et groupes de matériaux.','La révision Slide 1 Atmel, sa balle, les placements natifs et les quatre textures retrouvées.'],adapted:['La présentation normalise les dimensions et inverse Z pour le moteur actuel. La transformation inverse reste documentée.','L’essai de chute utilise Rapier et les collisions des modèles. La gravité conserve sa valeur numérique sur une géométrie à 0,02 : le temps est accéléré, sans restitution du moteur Newton.','La comparaison des deux Slide 1 est une disposition actuelle ; la révision StockRoom réutilise son export compact (positions arrondies, normales et matière adaptées).'],unestablished:['Les contrôles BallZ d’origine étaient incomplets et les 100 anneaux étaient explicitement temporaires. Aucun circuit ni objectif historique n’est inventé.','Les maquettes sans chargeur retrouvé restent des études de géométrie, pas des jeux terminés.']}});
console.log(JSON.stringify({check,sourceViews:ids.length,models:models.length,textures:textures.length,codeFiles:code.length}));
