// Offline reader for the three pinned CScene3D documents. The general Studio XML
// importer remains separate; this preserves each document's own historical action table.
import assert from 'node:assert/strict';
const entities=s=>s.replace(/&(quot|apos|lt|gt|amp);/g,(_,key)=>({quot:'"',apos:"'",lt:'<',gt:'>',amp:'&'})[key]);
const attrs=s=>Object.fromEntries([...s.matchAll(/([\w.-]+)\s*=\s*["']([^"']*)["']/g)].map(m=>[m[1],entities(m[2])]));
const child=(body,name)=>entities(body.match(new RegExp('<'+name+'\\b[^>]*>([\\s\\S]*?)</'+name+'>','i'))?.[1]?.trim()??'');
const num=(value,fallback)=>{if(value===undefined||value==='')return fallback;const n=Number(value);assert.ok(Number.isFinite(n),'Non-finite XML number');return n;};
const bool=(value,fallback)=>{if(value===undefined||value==='')return fallback;assert.ok(/^(true|false)$/i.test(value),'Invalid XML boolean');return value.toLowerCase()==='true';};
const vector=(body,name,fallback)=>{const m=body.match(new RegExp('<'+name+'\\b([^>]*?)(?:/\\s*>|>([\\s\\S]*?)</'+name+'>)','i'));if(!m)return [...fallback];const a=attrs(m[1]);return ['x','y','z'].map((key,i)=>num(a[key]??child(m[2]??'',key),fallback[i]));};

export function parseArchivedXml(xml){
 assert.ok(typeof xml==='string'&&xml.length>0&&xml.length<1_000_000,'Invalid archive XML size');
 assert.ok(!/<!DOCTYPE|<!ENTITY/i.test(xml),'External XML declarations are not supported');
 const root=xml.match(/<(C?Scene3D)\b/)?.[1];
 assert.ok(root&&xml.includes('</'+root+'>'),'Expected an archived Scene3D schema');
 const header=child(xml,'Actions')||child(xml,'ActionsHeader');assert.ok(header,'Missing per-document action table');
 // StockRoom's header lists geometries and physics materials after the object types.
 const objectTypes=root==='Scene3D'?header.split(/\r\n|\r|\n/,1)[0]:header;
 const actions=Object.fromEntries([...objectTypes.matchAll(/\b(\d+)\s*=\s*([A-Z][A-Z0-9_]*)/g)].map(m=>[m[1],m[2]]));
 const tag=root==='Scene3D'?'Obj3D':'Object3D';
 const matches=[...xml.matchAll(new RegExp('<'+tag+'\\b([^>]*)>([\\s\\S]*?)<\\/'+tag+'>','g'))];
 assert.ok(matches.length>0&&matches.length<=512);
 assert.equal(matches.length,(xml.match(new RegExp('<'+tag+'\\b','g'))??[]).length,'Unclosed source record');
 const objects=matches.map(([,attributes,body],index)=>{
  const a=attrs(attributes),type=num(a.Type??child(body,'Type'),-1);assert.ok(actions[type],'Unmapped source type '+type);
  return {index,type,action:actions[type],name:a.Name??child(body,'Name'),enabled:bool(a.Enabled??child(body,'bEnable'),true),mass:num(a.masse??child(body,'masse'),0),meshControlled:bool(a.MeshControlled??child(body,'MeshControlled'),false),newtonMaterial:num(a.NewtonMat??child(body,'iNewtonMat'),-1),position:vector(body,'Pos',[0,0,0]),rotation:vector(body,'Rot',[0,0,0]),scale:vector(body,'Scale',[1,1,1]),pathToMesh:child(body,'PathToMesh'),textureName:child(body,'TextureName')};
 });
 return {actions,objects};
}

/** Corroborate the empty targets in TestWorld with the library and native setup. */
export function resolveTestWorldBushCopies(records, libraryXml, nativeCode) {
 const [target, ...copies] = records.filter(record => record.name === 'Bushx1');
 assert.equal(target?.action, 'XMESH');
 assert.equal(copies.length, 2);
 for (const copy of copies) {
  assert.equal(copy.action, 'DUPLICATE');
  assert.equal(copy.pathToMesh, '');
  assert.ok(copy.index > target.index);
 }

 const library = parseArchivedXml(libraryXml).objects;
 const libraryTarget = library.find(record => record.name === target.name);
 assert.equal(libraryTarget?.action, 'XMESH');
 assert.equal(libraryTarget.pathToMesh, target.pathToMesh);
 const libraryCopies = library.filter(record =>
  record.action === 'DUPLICATE' && record.pathToMesh === libraryTarget.name);
 assert.deepEqual(libraryCopies.map(record => record.name), ['Bushx1_1', 'Bushx1_2']);

 const nativeSetup = nativeCode.match(/XMesh->LoadXFile\("([^"]+)"\);\s*XMesh->SetAlphaTest\(true\);\s*XMesh->SetScale\(([^)]+)\);[\s\S]*?PosBuissons\s*=\s*\{([^}]+)\}[\s\S]*?VecXMesh\.push_back\(XMesh->Duplicate\(\)\);/);
 assert.ok(nativeSetup, 'Missing native bush setup and duplication');
 assert.equal(nativeSetup[1], target.pathToMesh);
 const nativeScale = nativeSetup[2].split(',').map(value => Number(value.trim().replace(/f$/, '')));
 const positions = Array.from(nativeSetup[3].matchAll(/cTV_3DVECTOR\(([^)]+)\)/g),
  ([, coordinate]) => coordinate.split(',').map(Number));
 assert.deepEqual(target.scale, nativeScale);
 for (const copy of copies) assert.deepEqual(copy.scale, nativeScale);
 assert.equal(positions.length, 3);
 assert.deepEqual(copies.map(record => record.position), positions.slice(1));

 return {
  targetIndex: target.index,
  copyIndices: copies.map(record => record.index),
  libraryCopies: libraryCopies.map(record => record.name),
  nativePositions: positions,
 };
}

/** Counted 416-byte MGRP records, independently of the rounded legacy JSON. */
export function decodeXmlMaterials(bytes,geometry){
 assert.equal(geometry.materialRecordVersion,'MGRP');let start=null;
 for(let at=16;at+8<=bytes.length;){const tag=bytes.toString('latin1',at,at+4),size=bytes.readUInt32LE(at+4);if(tag==='MGRP'){assert.equal(size,geometry.materialCount*416);start=at+8;break;}at+=8+size;}
 assert.ok(start!==null,'Missing MGRP');
 return Array.from({length:geometry.materialCount},(_,index)=>{
  const at=start+index*416,name=bytes.toString('latin1',at,at+64).split('\0')[0],textureName=bytes.toString('latin1',at+64,at+128).split('\0')[0],color=Array.from({length:4},(_,i)=>bytes.readFloatLE(at+348+i*4));
  assert.ok(color.every(n=>Number.isFinite(n)&&n>=0&&n<=1.001));assert.ok(!textureName||/^[\w.-]+$/.test(textureName),'Unexpected native texture path');
  return {index,name,textureName,color};
 });
}
